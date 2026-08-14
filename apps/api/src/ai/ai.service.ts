import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ActivityResult,
  AgentTaskType,
  AiRunStatus,
  NotificationType,
  RepairAuditAction,
  RepairProposalStatus,
  RepairReviewDecision,
  TestProposalStatus
} from '@prisma/client';
import { createHash } from 'crypto';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { basename, extname, isAbsolute, normalize, resolve, sep } from 'path';
import { ActivityService } from '../activity/activity.service';
import { PaginationInput, parsePagination } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { AgentOrchestratorService } from './agent/agent-orchestrator.service';
import { PROMPT_VERSION } from './ai.types';
import { OllamaService } from './ollama/ollama.service';

const activeRunStatuses: AiRunStatus[] = [AiRunStatus.PENDING, AiRunStatus.RUNNING];
const allowedProposalExtensions = new Set(['.ts', '.tsx', '.js', '.jsx']);
const deniedPathSegments = new Set(['node_modules', '.git']);

@Injectable()
export class AiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ollama: OllamaService,
    private readonly orchestrator: AgentOrchestratorService,
    private readonly activity: ActivityService
  ) {}

  status() {
    return this.ollama.status();
  }

  async summary(ownerId: string) {
    const whereOwner = { project: { ownerId } };
    const [totalRuns, successfulRuns, failedRuns, proposals, approved, rejected] = await Promise.all([
      this.prisma.aiRun.count({ where: whereOwner }),
      this.prisma.aiRun.count({ where: { ...whereOwner, status: AiRunStatus.COMPLETED } }),
      this.prisma.aiRun.count({
        where: {
          ...whereOwner,
          status: { in: [AiRunStatus.FAILED, AiRunStatus.TIMEOUT, AiRunStatus.CANCELLED] }
        }
      }),
      this.prisma.repairProposal.count({
        where: { impact: { consumer: { project: { ownerId } } } }
      }),
      this.prisma.repairProposal.count({
        where: {
          impact: { consumer: { project: { ownerId } } },
          status: RepairProposalStatus.APPROVED
        }
      }),
      this.prisma.repairProposal.count({
        where: {
          impact: { consumer: { project: { ownerId } } },
          status: RepairProposalStatus.REJECTED
        }
      })
    ]);

    return {
      totalRuns,
      successfulRuns,
      failedRuns,
      repairProposals: proposals,
      approvedProposals: approved,
      rejectedProposals: rejected
    };
  }

  async analyzeImpact(ownerId: string, impactId: string, runAgain = false) {
    const impact = await this.prisma.consumerImpact.findFirst({
      where: {
        id: impactId,
        consumer: { project: { ownerId } }
      },
      include: {
        consumer: { include: { project: { select: { id: true } } } },
        contractChange: { select: { id: true } }
      }
    });

    if (!impact) {
      throw new NotFoundException({
        code: 'IMPACT_NOT_FOUND',
        message: 'Consumer impact not found'
      });
    }

    const inMemoryActive = this.orchestrator.activeRunForImpact(impactId);
    if (inMemoryActive) {
      const active = await this.prisma.aiRun.findUnique({
        where: { id: inMemoryActive },
        select: { id: true, status: true }
      });
      if (active && activeRunStatuses.includes(active.status)) {
        return { aiRunId: active.id, status: active.status };
      }
    }

    const existingActive = await this.prisma.aiRun.findFirst({
      where: {
        impactId,
        status: { in: activeRunStatuses }
      },
      orderBy: { createdAt: 'desc' }
    });

    if (existingActive) {
      return { aiRunId: existingActive.id, status: existingActive.status };
    }

    const run = await this.prisma.aiRun.create({
      data: {
        projectId: impact.consumer.project.id,
        consumerId: impact.consumerId,
        contractChangeId: impact.contractChange.id,
        impactId: impact.id,
        status: AiRunStatus.PENDING,
        model: this.ollama.model,
        promptVersion: PROMPT_VERSION,
        temperature: this.ollama.temperature,
        tasks: {
          create: [
            AgentTaskType.IMPACT_ANALYSIS,
            AgentTaskType.REPAIR_PLANNING,
            AgentTaskType.PATCH_PROPOSAL,
            AgentTaskType.TEST_PROPOSAL
          ].map((taskType) => ({
            taskType,
            promptVersion: PROMPT_VERSION
          }))
        }
      }
    });

    this.orchestrator.enqueue(ownerId, ownerId, run.id, impact.id);
    return {
      aiRunId: run.id,
      status: run.status,
      runAgain
    };
  }

  async findRun(ownerId: string, id: string) {
    const run = await this.prisma.aiRun.findFirst({
      where: {
        id,
        project: { ownerId }
      },
      include: aiRunInclude()
    });

    if (!run) {
      throw new NotFoundException({
        code: 'AI_RUN_NOT_FOUND',
        message: 'AI run not found'
      });
    }

    return {
      ...run,
      repairProposals: await Promise.all(
        run.repairProposals.map((proposal) => this.withProposalFreshness(proposal))
      )
    };
  }

  async findImpactRuns(ownerId: string, impactId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    await this.assertImpactOwner(ownerId, impactId);
    const runs = await this.prisma.aiRun.findMany({
      where: { impactId },
      include: aiRunInclude(),
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });

    return Promise.all(
      runs.map(async (run) => ({
        ...run,
        repairProposals: await Promise.all(
          run.repairProposals.map((proposal) => this.withProposalFreshness(proposal))
        )
      }))
    );
  }

  async findRepairProposals(ownerId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    const proposals = await this.prisma.repairProposal.findMany({
      where: {
        impact: { consumer: { project: { ownerId } } }
      },
      include: repairProposalInclude(),
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });

    return Promise.all(proposals.map((proposal) => this.withProposalFreshness(proposal)));
  }

  async findRepairProposal(ownerId: string, id: string) {
    const proposal = await this.prisma.repairProposal.findFirst({
      where: {
        id,
        impact: { consumer: { project: { ownerId } } }
      },
      include: repairProposalInclude()
    });

    if (!proposal) {
      throw this.proposalNotFound();
    }

    return this.withProposalFreshness(proposal);
  }

  async findRepairProposalTests(ownerId: string, id: string) {
    const proposal = await this.findRepairProposal(ownerId, id);
    return proposal.tests;
  }

  async approveProposal(ownerId: string, proposalId: string) {
    const proposal = await this.findRepairProposal(ownerId, proposalId);
    if (proposal.status !== RepairProposalStatus.PROPOSED) {
      throw new BadRequestException({
        code: 'REPAIR_PROPOSAL_NOT_REVIEWABLE',
        message: 'Only proposed repairs can be approved.'
      });
    }
    if (proposal.isStale) {
      throw new BadRequestException({
        code: 'REPAIR_PROPOSAL_STALE',
        message: 'The source file changed after this proposal was created. Generate a new proposal before approval.'
      });
    }

    return this.reviewProposal(ownerId, proposal.id, RepairReviewDecision.APPROVED);
  }

  async rejectProposal(ownerId: string, proposalId: string, reason?: string) {
    const proposal = await this.findRepairProposal(ownerId, proposalId);
    if (proposal.status !== RepairProposalStatus.PROPOSED) {
      throw new BadRequestException({
        code: 'REPAIR_PROPOSAL_NOT_REVIEWABLE',
        message: 'Only proposed repairs can be rejected.'
      });
    }

    return this.reviewProposal(ownerId, proposal.id, RepairReviewDecision.REJECTED, reason);
  }

  private async reviewProposal(
    userId: string,
    proposalId: string,
    decision: RepairReviewDecision,
    reason?: string
  ) {
    const status = decision === RepairReviewDecision.APPROVED
      ? RepairProposalStatus.APPROVED
      : RepairProposalStatus.REJECTED;
    const testStatus = decision === RepairReviewDecision.APPROVED
      ? TestProposalStatus.APPROVED
      : TestProposalStatus.REJECTED;
    const auditAction = decision === RepairReviewDecision.APPROVED
      ? RepairAuditAction.APPROVED
      : RepairAuditAction.REJECTED;

    await this.prisma.$transaction(async (tx) => {
      await tx.repairReview.create({
        data: {
          repairProposalId: proposalId,
          reviewerId: userId,
          decision,
          reason
        }
      });
      await tx.repairAuditLog.create({
        data: {
          repairProposalId: proposalId,
          userId,
          action: RepairAuditAction.REVIEWED,
          metadata: { decision, reason: reason ?? null }
        }
      });
      await tx.repairAuditLog.create({
        data: {
          repairProposalId: proposalId,
          userId,
          action: auditAction,
          metadata: { reason: reason ?? null }
        }
      });
      await tx.testProposal.updateMany({
        where: { repairProposalId: proposalId },
        data: { status: testStatus }
      });
      await tx.repairProposal.update({
        where: { id: proposalId },
        data: { status }
      });
    });

    const proposal = await this.prisma.repairProposal.findUnique({
      where: { id: proposalId },
      include: { impact: { include: { consumer: true } } }
    });
    if (proposal) {
      const approved = decision === RepairReviewDecision.APPROVED;
      await this.activity.record({
        userId,
        projectId: proposal.impact.consumer.projectId,
        action: approved ? 'REPAIR_APPROVED' : 'REPAIR_REJECTED',
        resourceType: 'RepairProposal',
        resourceId: proposal.id,
        title: approved ? 'Repair approved' : 'Repair rejected',
        message: approved ? `${proposal.title} was approved.` : `${proposal.title} was rejected.`,
        result: approved ? ActivityResult.SUCCESS : ActivityResult.WARNING,
        metadata: { reason: reason ?? null }
      });
      await this.activity.notify({
        userId,
        projectId: proposal.impact.consumer.projectId,
        type: NotificationType.REPAIR_READY,
        title: approved ? 'Repair approved' : 'Repair reviewed',
        message: approved ? 'Validation can now be started for this repair.' : 'A repair proposal was rejected.',
        resourceType: 'RepairProposal',
        resourceId: proposal.id
      });
    }

    return this.findRepairProposal(userId, proposalId);
  }

  private async withProposalFreshness<
    T extends {
      originalFilePath: string;
      originalCodeHash: string;
      impact?: {
        scan?: { rootPath: string | null } | null;
        consumer?: { localPath: string | null } | null;
      } | null;
    }
  >(proposal: T) {
    return {
      ...proposal,
      ...(await this.proposalFreshness(proposal))
    };
  }

  private async proposalFreshness(proposal: {
    originalFilePath: string;
    originalCodeHash: string;
    impact?: {
      scan?: { rootPath: string | null } | null;
      consumer?: { localPath: string | null } | null;
    } | null;
  }) {
    const rootPath = proposal.impact?.scan?.rootPath ?? proposal.impact?.consumer?.localPath ?? null;

    if (!rootPath) {
      return {
        currentCodeHash: null,
        isStale: false,
        staleReason: 'Source root is unavailable for stale detection.'
      };
    }

    const safeRoot = resolve(rootPath);
    if (!isSafeRelativePath(proposal.originalFilePath)) {
      return {
        currentCodeHash: null,
        isStale: true,
        staleReason: 'The proposal path is not safe to read.'
      };
    }

    const absolutePath = resolve(safeRoot, proposal.originalFilePath);
    if (!isInside(safeRoot, absolutePath)) {
      return {
        currentCodeHash: null,
        isStale: true,
        staleReason: 'The proposal path is outside the consumer source root.'
      };
    }

    if (!existsSync(absolutePath)) {
      return {
        currentCodeHash: null,
        isStale: true,
        staleReason: 'The source file for this proposal no longer exists.'
      };
    }

    try {
      const currentCodeHash = sha256(await readFile(absolutePath, 'utf8'));
      const isStale = currentCodeHash !== proposal.originalCodeHash;

      return {
        currentCodeHash,
        isStale,
        staleReason: isStale
          ? 'The source file content no longer matches the code used to create this proposal.'
          : null
      };
    } catch {
      return {
        currentCodeHash: null,
        isStale: true,
        staleReason: 'The source file could not be read for stale detection.'
      };
    }
  }

  private async assertImpactOwner(ownerId: string, impactId: string) {
    const impact = await this.prisma.consumerImpact.findFirst({
      where: {
        id: impactId,
        consumer: { project: { ownerId } }
      },
      select: { id: true }
    });

    if (!impact) {
      throw new NotFoundException({
        code: 'IMPACT_NOT_FOUND',
        message: 'Consumer impact not found'
      });
    }
  }

  private proposalNotFound() {
    return new NotFoundException({
      code: 'REPAIR_PROPOSAL_NOT_FOUND',
      message: 'Repair proposal not found'
    });
  }
}

function aiRunInclude() {
  return {
    project: { select: { id: true, name: true } },
    consumer: { select: { id: true, name: true, projectId: true } },
    contractChange: {
      include: {
        contract: { include: { provider: true } },
        oldVersion: { select: { id: true, versionLabel: true } },
        newVersion: { select: { id: true, versionLabel: true } }
      }
    },
    impact: true,
    tasks: { orderBy: { createdAt: 'asc' as const } },
    repairProposals: {
      include: {
        impact: {
          include: {
            consumer: { select: { localPath: true } },
            scan: { select: { rootPath: true } }
          }
        },
        tests: true,
        reviews: {
          include: { reviewer: { select: { id: true, name: true, email: true } } },
          orderBy: { createdAt: 'desc' as const }
        }
      },
      orderBy: { createdAt: 'desc' as const }
    }
  };
}

function repairProposalInclude() {
  return {
    aiRun: {
      include: {
        tasks: { orderBy: { createdAt: 'asc' as const } }
      }
    },
    impact: {
      include: {
        consumer: { include: { project: { select: { id: true, name: true } } } },
        scan: { select: { id: true, status: true, rootPath: true, createdAt: true, completedAt: true } },
        contractChange: {
          include: {
            contract: { include: { provider: true } },
            oldVersion: { select: { id: true, versionLabel: true } },
            newVersion: { select: { id: true, versionLabel: true } }
          }
        }
      }
    },
    tests: { orderBy: { createdAt: 'asc' as const } },
    reviews: {
      include: { reviewer: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'desc' as const }
    },
    auditLogs: { orderBy: { createdAt: 'desc' as const } }
  };
}

function isSafeRelativePath(value: string) {
  if (!value || isAbsolute(value)) {
    return false;
  }
  const normalized = normalize(value);
  if (normalized.startsWith('..') || normalized.includes(`..${sep}`)) {
    return false;
  }
  const segments = normalized.split(/[\\/]+/);
  if (segments.some((segment) => deniedPathSegments.has(segment))) {
    return false;
  }
  const lowerName = basename(normalized).toLowerCase();
  if (
    lowerName === '.env' ||
    lowerName.startsWith('.env.') ||
    lowerName.endsWith('.pem') ||
    lowerName.endsWith('.key') ||
    lowerName.startsWith('credentials.') ||
    lowerName.startsWith('secrets.') ||
    lowerName.startsWith('service-account.')
  ) {
    return false;
  }
  return allowedProposalExtensions.has(extname(normalized).toLowerCase());
}

function isInside(rootPath: string, targetPath: string) {
  const root = resolve(rootPath);
  const target = resolve(targetPath);
  return target === root || target.startsWith(root.endsWith(sep) ? root : `${root}${sep}`);
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

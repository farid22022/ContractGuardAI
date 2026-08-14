import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ActivityResult,
  RepairProposalStatus,
  RepairRunStatus,
  ValidationAuditAction
} from '@prisma/client';
import { ActivityService } from '../activity/activity.service';
import { PaginationInput, parsePagination } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { DockerService } from './docker.service';
import { ValidationOrchestratorService } from './validation-orchestrator.service';
import { ValidationQueueService } from './validation-queue.service';

const activeRepairRunStatuses: RepairRunStatus[] = [
  RepairRunStatus.PENDING,
  RepairRunStatus.PREPARING,
  RepairRunStatus.PATCHING,
  RepairRunStatus.INSTALLING,
  RepairRunStatus.TYPECHECKING,
  RepairRunStatus.LINTING,
  RepairRunStatus.TESTING,
  RepairRunStatus.BUILDING,
  RepairRunStatus.CONTRACT_TESTING,
  RepairRunStatus.PACT_TESTING,
  RepairRunStatus.SCANNING,
  RepairRunStatus.VERIFYING
];

@Injectable()
export class ValidationService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly docker: DockerService,
    private readonly queue: ValidationQueueService,
    private readonly orchestrator: ValidationOrchestratorService,
    private readonly activity: ActivityService,
    private readonly config: ConfigService
  ) {}

  async onModuleInit() {
    const staleRuns = await this.prisma.repairRun.findMany({
      where: { status: { in: activeRepairRunStatuses } },
      select: { id: true }
    });
    if (staleRuns.length > 0) {
      await this.prisma.repairRun.updateMany({
        where: { id: { in: staleRuns.map((run) => run.id) } },
        data: {
          status: RepairRunStatus.FAILED,
          errorMessage: 'Validation process interrupted by server restart.',
          completedAt: new Date()
        }
      });
    }
    await this.docker.cleanupOrphans([]);
  }

  dockerStatus() {
    return this.docker.status();
  }

  async startValidation(ownerId: string, userId: string, proposalId: string) {
    const proposal = await this.prisma.repairProposal.findFirst({
      where: {
        id: proposalId,
        impact: { consumer: { project: { ownerId } } }
      },
      include: {
        impact: {
          include: {
            consumer: { include: { project: { select: { id: true } } } }
          }
        }
      }
    });

    if (!proposal) {
      throw new NotFoundException({
        code: 'REPAIR_PROPOSAL_NOT_FOUND',
        message: 'Repair proposal not found'
      });
    }
    if (proposal.status !== RepairProposalStatus.APPROVED) {
      throw new BadRequestException({
        code: 'REPAIR_PROPOSAL_NOT_APPROVED',
        message: 'Only approved repair proposals can enter validation.'
      });
    }

    await this.assertValidationCapacity(ownerId, proposal.impact.consumer.project.id);

    const active = await this.prisma.repairRun.findFirst({
      where: {
        repairProposalId: proposal.id,
        status: { in: activeRepairRunStatuses }
      },
      include: repairRunInclude(),
      orderBy: { createdAt: 'desc' }
    });
    if (active) {
      return active;
    }

    const run = await this.prisma.repairRun.create({
      data: {
        repairProposalId: proposal.id,
        consumerId: proposal.impact.consumerId,
        projectId: proposal.impact.consumer.project.id,
        status: RepairRunStatus.PENDING,
        auditLogs: {
          create: {
            userId,
            projectId: proposal.impact.consumer.project.id,
            consumerId: proposal.impact.consumerId,
            repairProposalId: proposal.id,
            action: ValidationAuditAction.VALIDATION_STARTED,
            metadata: { queued: true }
          }
        }
      },
      include: repairRunInclude()
    });

    this.queue.enqueue(run.id, () => this.orchestrator.execute(run.id, userId));
    await this.activity.record({
      userId,
      projectId: proposal.impact.consumer.project.id,
      action: 'VALIDATION_STARTED',
      resourceType: 'RepairRun',
      resourceId: run.id,
      title: 'Validation started',
      message: `${proposal.title} entered isolated validation.`,
      result: ActivityResult.INFO,
      metadata: { repairProposalId: proposal.id }
    });
    return run;
  }

  async cancel(ownerId: string, runId: string) {
    const run = await this.assertRepairRunOwner(ownerId, runId);
    if (run.status !== RepairRunStatus.PENDING && run.status !== RepairRunStatus.PREPARING) {
      throw new BadRequestException({
        code: 'REPAIR_RUN_NOT_CANCELLABLE',
        message: 'Only queued or preparing validation runs can be cancelled.'
      });
    }
    this.queue.cancel(runId);
    return this.prisma.repairRun.update({
      where: { id: runId },
      data: {
        status: RepairRunStatus.CANCELLED,
        completedAt: new Date(),
        errorMessage: 'Validation cancelled by developer.'
      },
      include: repairRunInclude()
    });
  }

  async findRun(ownerId: string, runId: string) {
    const run = await this.prisma.repairRun.findFirst({
      where: {
        id: runId,
        project: { ownerId }
      },
      include: repairRunInclude()
    });
    if (!run) {
      throw new NotFoundException({
        code: 'REPAIR_RUN_NOT_FOUND',
        message: 'Repair run not found'
      });
    }
    return run;
  }

  async findProposalRuns(ownerId: string, proposalId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    await this.assertProposalOwner(ownerId, proposalId);
    return this.prisma.repairRun.findMany({
      where: { repairProposalId: proposalId },
      include: repairRunInclude(),
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });
  }

  async findProjectRuns(ownerId: string, projectId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    await this.assertProjectOwner(ownerId, projectId);
    return this.prisma.repairRun.findMany({
      where: { projectId },
      include: repairRunInclude(),
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });
  }

  async findRuns(ownerId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    return this.prisma.repairRun.findMany({
      where: { project: { ownerId } },
      include: repairRunInclude(),
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });
  }

  async report(ownerId: string, runId: string) {
    const run = await this.findRun(ownerId, runId);
    return {
      repairRunId: run.id,
      repairProposalId: run.repairProposalId,
      projectId: run.projectId,
      consumerId: run.consumerId,
      status: run.status,
      overallStatus: run.repairVerification?.status ?? 'NOT_VALIDATED',
      score: run.repairVerification?.score ?? 0,
      patch: run.patchApplication
        ? {
            status: run.patchApplication.status,
            filesChanged: run.patchApplication.filesChanged,
            linesAdded: run.patchApplication.linesAdded,
            linesRemoved: run.patchApplication.linesRemoved
          }
        : null,
      validation: run.validationResult
        ? {
            typecheck: run.validationResult.typecheckStatus,
            lint: run.validationResult.lintStatus,
            tests: run.validationResult.testStatus,
            build: run.validationResult.buildStatus,
            contract: run.validationResult.contractStatus,
            pact: run.validationResult.pactStatus,
            summary: run.validationResult.summary
          }
        : null,
      postRepairScan: run.repairImpactResult?.status ?? 'UNKNOWN',
      stages: run.validationRuns.map((stage) => ({
        stage: stage.stage,
        status: stage.status,
        exitCode: stage.exitCode,
        durationMs: stage.durationMs,
        summary: stage.summary
      }))
    };
  }

  private async assertRepairRunOwner(ownerId: string, runId: string) {
    const run = await this.prisma.repairRun.findFirst({
      where: { id: runId, project: { ownerId } },
      select: { id: true, status: true }
    });
    if (!run) {
      throw new NotFoundException({
        code: 'REPAIR_RUN_NOT_FOUND',
        message: 'Repair run not found'
      });
    }
    return run;
  }

  private async assertProposalOwner(ownerId: string, proposalId: string) {
    const proposal = await this.prisma.repairProposal.findFirst({
      where: {
        id: proposalId,
        impact: { consumer: { project: { ownerId } } }
      },
      select: { id: true }
    });
    if (!proposal) {
      throw new NotFoundException({
        code: 'REPAIR_PROPOSAL_NOT_FOUND',
        message: 'Repair proposal not found'
      });
    }
  }

  private async assertProjectOwner(ownerId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, ownerId },
      select: { id: true }
    });
    if (!project) {
      throw new NotFoundException({
        code: 'PROJECT_NOT_FOUND',
        message: 'Project not found'
      });
    }
  }

  private async assertValidationCapacity(ownerId: string, projectId: string) {
    const [activeForUser, activeForProject] = await Promise.all([
      this.prisma.repairRun.count({
        where: { project: { ownerId }, status: { in: activeRepairRunStatuses } }
      }),
      this.prisma.repairRun.count({
        where: { projectId, status: { in: activeRepairRunStatuses } }
      })
    ]);
    const maxPerUser = readInteger(this.config.get<string>('MAX_ACTIVE_VALIDATIONS_PER_USER'), 2);
    const maxPerProject = readInteger(this.config.get<string>('MAX_ACTIVE_VALIDATIONS_PER_PROJECT'), 3);
    if (activeForUser >= maxPerUser) {
      throw new BadRequestException({
        code: 'VALIDATION_USER_LIMIT_REACHED',
        message: 'Too many validations are already active for this user.'
      });
    }
    if (activeForProject >= maxPerProject) {
      throw new BadRequestException({
        code: 'VALIDATION_PROJECT_LIMIT_REACHED',
        message: 'Too many validations are already active for this project.'
      });
    }
  }
}

export function repairRunInclude() {
  return {
    project: { select: { id: true, name: true } },
    consumer: { select: { id: true, name: true, projectId: true, localPath: true } },
    repairProposal: {
      include: {
        impact: {
          include: {
            contractChange: {
              include: {
                contract: { include: { provider: true } },
                oldVersion: { select: { id: true, versionLabel: true } },
                newVersion: { select: { id: true, versionLabel: true } }
              }
            },
            consumer: true
          }
        }
      }
    },
    validationRuns: { orderBy: { createdAt: 'asc' as const } },
    validationResult: true,
    artifacts: { orderBy: { createdAt: 'desc' as const } },
    patchApplication: true,
    baselineValidation: true,
    pactValidation: true,
    repairVerification: true,
    repairImpactResult: true,
    auditLogs: { orderBy: { createdAt: 'desc' as const } }
  };
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

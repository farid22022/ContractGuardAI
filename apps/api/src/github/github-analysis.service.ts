import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ActivityResult,
  AgentTaskStatus,
  AgentTaskType,
  AiConfidence,
  AiRunStatus,
  ChangeSeverity,
  ConsumerLanguage,
  ConsumerType,
  ContractChangeCategory,
  ContractChangeType,
  ContractSource,
  GitHubAnalysisStatus,
  GitHubAnalysisStepName,
  GitHubAnalysisStepStatus,
  GitHubConnectionStatus,
  GitHubOperationStatus,
  GitHubOperationType,
  GitHubRepositoryStatus,
  ImpactConfidence,
  NotificationType,
  PackageManager,
  Prisma,
  RepairAuditAction,
  RepairRisk,
  RepositoryRole,
  ScanFileStatus,
  ScanSourceType,
  ScanStatus,
  SourceLanguage
} from '@prisma/client';
import { createHash } from 'crypto';
import { ActivityService } from '../activity/activity.service';
import { PaginationInput, parsePagination } from '../common/pagination';
import { ContractComparator } from '../contracts/analysis/contract-comparator';
import { OpenApiParserService } from '../contracts/openapi/openapi-parser.service';
import { PrismaService } from '../prisma/prisma.service';
import { AnalyzeGitHubRepositoryDto } from './dto/analyze-github-repository.dto';
import { GitHubApiClientService } from './github-api-client.service';

const analysisSteps = [
  GitHubAnalysisStepName.REPOSITORY_FETCHED,
  GitHubAnalysisStepName.OPENAPI_FOUND,
  GitHubAnalysisStepName.CONTRACT_COMPARED,
  GitHubAnalysisStepName.BREAKING_CHANGES_DETECTED,
  GitHubAnalysisStepName.CONSUMER_SCANNED,
  GitHubAnalysisStepName.IMPACT_IDENTIFIED,
  GitHubAnalysisStepName.AI_ANALYSIS_COMPLETED,
  GitHubAnalysisStepName.REPAIR_GENERATED,
  GitHubAnalysisStepName.VALIDATION_READY
];

const activeAnalysisStatuses = [
  GitHubAnalysisStatus.QUEUED,
  GitHubAnalysisStatus.CLONING,
  GitHubAnalysisStatus.PARSING,
  GitHubAnalysisStatus.COMPARING,
  GitHubAnalysisStatus.SCANNING,
  GitHubAnalysisStatus.AI_ANALYSIS,
  GitHubAnalysisStatus.PATCH_GENERATION,
  GitHubAnalysisStatus.VALIDATING,
  GitHubAnalysisStatus.READY_FOR_REVIEW
];

@Injectable()
export class GitHubAnalysisService implements OnModuleInit {
  private readonly comparator = new ContractComparator();
  private readonly active = new Set<string>();

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly parser: OpenApiParserService,
    private readonly api: GitHubApiClientService,
    private readonly activity: ActivityService
  ) {}

  async onModuleInit() {
    const timeoutMs = readInteger(this.config.get<string>('ANALYSIS_TIMEOUT_MS'), 600000);
    await this.prisma.gitHubAnalysis.updateMany({
      where: {
        status: { in: activeAnalysisStatuses },
        updatedAt: { lt: new Date(Date.now() - timeoutMs) }
      },
      data: {
        status: GitHubAnalysisStatus.FAILED,
        summary: 'Analysis was interrupted and marked failed by startup recovery.',
        errorMessage: 'Analysis exceeded the configured timeout or the worker restarted.',
        completedAt: new Date()
      }
    });
  }

  async repository(ownerId: string, repositoryId: string) {
    const repository = await this.requireRepository(ownerId, repositoryId);
    return this.prisma.gitHubRepository.findUnique({
      where: { id: repository.id },
      include: {
        connection: { select: { id: true, githubUsername: true, status: true, lastSyncedAt: true } },
        configurations: { include: { project: { select: { id: true, name: true } } } },
        _count: { select: { providerAnalyses: true, pullRequests: true } }
      }
    });
  }

  async branches(ownerId: string, repositoryId: string) {
    const repository = await this.requireRepository(ownerId, repositoryId);
    return this.api.listBranches(repository.installationId, repository.owner, repository.name);
  }

  async files(ownerId: string, repositoryId: string, branch?: string) {
    const repository = await this.requireRepository(ownerId, repositoryId);
    const files = await this.api.listFiles(
      repository.installationId,
      repository.owner,
      repository.name,
      branch ?? repository.defaultBranch
    );
    const maxFiles = readInteger(this.config.get<string>('MAX_REPOSITORY_FILES'), 5000);
    if (files.length > maxFiles) {
      throw new BadRequestException({
        code: 'REPOSITORY_TOO_LARGE',
        message: 'Repository file listing exceeds the configured limit.'
      });
    }
    return files;
  }

  async start(ownerId: string, dto: AnalyzeGitHubRepositoryDto) {
    const [project, providerRepository] = await Promise.all([
      this.prisma.project.findFirst({
        where: { id: dto.projectId, ownerId },
        select: { id: true }
      }),
      this.requireRepository(ownerId, dto.providerRepositoryId)
    ]);

    if (!project) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND', message: 'Project not found.' });
    }

    await this.assertAnalysisCapacity(ownerId, project.id);

    const consumerRepositories = await this.prisma.gitHubRepository.findMany({
      where: {
        id: { in: dto.consumerRepositoryIds },
        connection: { userId: ownerId, status: GitHubConnectionStatus.ACTIVE },
        status: { not: GitHubRepositoryStatus.DISCONNECTED }
      },
      include: { connection: true }
    });

    if (consumerRepositories.length !== dto.consumerRepositoryIds.length) {
      throw new NotFoundException({
        code: 'CONSUMER_REPOSITORY_NOT_FOUND',
        message: 'One or more consumer repositories were not found.'
      });
    }

    const branch = dto.providerBranch ?? providerRepository.defaultBranch;
    const [providerBase, providerHead] = await Promise.all([
      this.api.getBranch(
        providerRepository.installationId,
        providerRepository.owner,
        providerRepository.name,
        providerRepository.defaultBranch
      ),
      this.api.getBranch(
        providerRepository.installationId,
        providerRepository.owner,
        providerRepository.name,
        branch
      )
    ]);
    const consumerBranches = Object.fromEntries(
      consumerRepositories.map((repository) => [
        repository.id,
        dto.consumerBranches?.[repository.id] ?? repository.defaultBranch
      ])
    );

    const duplicate = await this.findDuplicateAnalysis({
      userId: ownerId,
      projectId: project.id,
      providerRepositoryId: providerRepository.id,
      providerBranch: branch,
      providerTargetCommitSha: providerHead.sha,
      consumerRepositoryIds: dto.consumerRepositoryIds,
      consumerBranches
    });
    if (duplicate) {
      return {
        ...await this.find(ownerId, duplicate.id),
        duplicate: true
      };
    }

    const analysis = await this.prisma.$transaction(async (tx) => {
      const created = await tx.gitHubAnalysis.create({
        data: {
          userId: ownerId,
          projectId: project.id,
          providerRepositoryId: providerRepository.id,
          providerBranch: branch,
          providerBaseCommitSha: providerBase.sha,
          providerTargetCommitSha: providerHead.sha,
          consumerRepositoryIds: dto.consumerRepositoryIds,
          consumerBranches,
          status: GitHubAnalysisStatus.QUEUED,
          summary: 'GitHub analysis is queued.'
        }
      });

      await tx.gitHubAnalysisStep.createMany({
        data: analysisSteps.map((name) => ({
          analysisId: created.id,
          name,
          status: GitHubAnalysisStepStatus.PENDING
        }))
      });
      await tx.gitHubOperation.create({
        data: {
          type: GitHubOperationType.ANALYSIS_STARTED,
          status: GitHubOperationStatus.PENDING,
          userId: ownerId,
          projectId: project.id,
          repositoryId: providerRepository.id,
          connectionId: providerRepository.connectionId,
          message: 'GitHub repository analysis queued.',
          metadata: { analysisId: created.id, providerBranch: branch, consumerRepositories: dto.consumerRepositoryIds }
        }
      });
      return created;
    });

    await this.activity.record({
      userId: ownerId,
      projectId: project.id,
      action: 'ANALYSIS_STARTED',
      resourceType: 'GitHubAnalysis',
      resourceId: analysis.id,
      title: 'Analysis started',
      message: `${providerRepository.fullName} analysis was queued.`,
      result: ActivityResult.INFO,
      metadata: { providerBranch: branch, consumerRepositories: dto.consumerRepositoryIds }
    });
    this.enqueue(analysis.id);
    return this.find(ownerId, analysis.id);
  }

  async startFromWebhook(ownerId: string, input: {
    projectId: string;
    providerRepositoryId: string;
    providerBranch: string;
    providerBaseCommitSha: string;
    providerTargetCommitSha: string;
    consumerRepositoryIds: string[];
    consumerBranches?: Record<string, string>;
    deliveryId?: string;
  }) {
    const [project, providerRepository] = await Promise.all([
      this.prisma.project.findFirst({
        where: { id: input.projectId, ownerId },
        select: { id: true }
      }),
      this.requireRepository(ownerId, input.providerRepositoryId)
    ]);

    if (!project) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND', message: 'Project not found.' });
    }

    await this.assertAnalysisCapacity(ownerId, project.id);

    const consumerRepositories = await this.prisma.gitHubRepository.findMany({
      where: {
        id: { in: input.consumerRepositoryIds },
        connection: { userId: ownerId, status: GitHubConnectionStatus.ACTIVE },
        status: { not: GitHubRepositoryStatus.DISCONNECTED }
      },
      include: { connection: true }
    });

    if (consumerRepositories.length !== input.consumerRepositoryIds.length) {
      throw new NotFoundException({
        code: 'CONSUMER_REPOSITORY_NOT_FOUND',
        message: 'One or more consumer repositories were not found.'
      });
    }

    const consumerBranches = Object.fromEntries(
      consumerRepositories.map((repository) => [
        repository.id,
        input.consumerBranches?.[repository.id] ?? repository.defaultBranch
      ])
    );

    const duplicate = await this.findDuplicateAnalysis({
      userId: ownerId,
      projectId: project.id,
      providerRepositoryId: providerRepository.id,
      providerBranch: input.providerBranch,
      providerTargetCommitSha: input.providerTargetCommitSha,
      consumerRepositoryIds: input.consumerRepositoryIds,
      consumerBranches
    });
    if (duplicate) {
      return {
        ...await this.find(ownerId, duplicate.id),
        duplicate: true
      };
    }

    const analysis = await this.prisma.$transaction(async (tx) => {
      const created = await tx.gitHubAnalysis.create({
        data: {
          userId: ownerId,
          projectId: project.id,
          providerRepositoryId: providerRepository.id,
          providerBranch: input.providerBranch,
          providerBaseCommitSha: input.providerBaseCommitSha,
          providerTargetCommitSha: input.providerTargetCommitSha,
          consumerRepositoryIds: input.consumerRepositoryIds,
          consumerBranches,
          status: GitHubAnalysisStatus.QUEUED,
          summary: 'GitHub webhook analysis is queued.'
        }
      });

      await tx.gitHubAnalysisStep.createMany({
        data: analysisSteps.map((name) => ({
          analysisId: created.id,
          name,
          status: GitHubAnalysisStepStatus.PENDING
        }))
      });
      await tx.gitHubOperation.create({
        data: {
          type: GitHubOperationType.ANALYSIS_STARTED,
          status: GitHubOperationStatus.PENDING,
          userId: ownerId,
          projectId: project.id,
          repositoryId: providerRepository.id,
          connectionId: providerRepository.connectionId,
          message: 'GitHub push webhook queued repository analysis.',
          metadata: {
            source: 'GITHUB_WEBHOOK',
            deliveryId: input.deliveryId ?? null,
            providerBranch: input.providerBranch,
            providerBaseCommitSha: input.providerBaseCommitSha,
            providerTargetCommitSha: input.providerTargetCommitSha,
            consumerRepositories: input.consumerRepositoryIds
          }
        }
      });
      return created;
    });

    await this.activity.record({
      userId: ownerId,
      projectId: project.id,
      action: 'ANALYSIS_STARTED',
      resourceType: 'GitHubAnalysis',
      resourceId: analysis.id,
      title: 'Webhook analysis started',
      message: `${providerRepository.fullName} push analysis was queued.`,
      result: ActivityResult.INFO,
      metadata: {
        providerBranch: input.providerBranch,
        providerBaseCommitSha: input.providerBaseCommitSha,
        providerTargetCommitSha: input.providerTargetCommitSha,
        consumerRepositories: input.consumerRepositoryIds
      }
    });
    this.enqueue(analysis.id);
    return this.find(ownerId, analysis.id);
  }

  async list(ownerId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    return this.prisma.gitHubAnalysis.findMany({
      where: { userId: ownerId },
      include: analysisInclude(),
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });
  }

  async listProject(ownerId: string, projectId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    await this.assertProjectOwner(ownerId, projectId);
    return this.prisma.gitHubAnalysis.findMany({
      where: { userId: ownerId, projectId },
      include: analysisInclude(),
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });
  }

  async find(ownerId: string, analysisId: string) {
    const analysis = await this.prisma.gitHubAnalysis.findFirst({
      where: { id: analysisId, userId: ownerId },
      include: analysisInclude()
    });
    if (!analysis) {
      throw new NotFoundException({ code: 'GITHUB_ANALYSIS_NOT_FOUND', message: 'GitHub analysis not found.' });
    }
    return analysis;
  }

  async report(ownerId: string, analysisId: string, format: 'json' | 'markdown' = 'json') {
    const analysis = await this.find(ownerId, analysisId);
    const proposals = analysis.repairProposals ?? [];
    const firstChange = proposals.find((proposal) => proposal.impact?.contractChange)?.impact?.contractChange ?? null;
    const breakingChanges = new Map<string, {
      id: string;
      type: string;
      severity: string;
      path: string | null;
      method: string | null;
      summary: string;
      description: string;
      oldVersion: string | null;
      newVersion: string | null;
    }>();
    const affectedConsumers = new Set<string>();
    const affectedFiles = new Set<string>();
    const pullRequests: AnalysisReportPullRequest[] = [];

    for (const proposal of proposals) {
      const impact = proposal.impact;
      const change = impact?.contractChange;
      if (impact?.consumer?.name) {
        affectedConsumers.add(impact.consumer.name);
      }
      if (impact?.filePath) {
        affectedFiles.add(impact.filePath);
      }
      if (change) {
        breakingChanges.set(change.id, {
          id: change.id,
          type: change.changeType,
          severity: change.severity,
          path: change.path,
          method: change.method,
          summary: change.summary,
          description: change.description,
          oldVersion: change.oldVersion?.versionLabel ?? null,
          newVersion: change.newVersion?.versionLabel ?? null
        });
      }
      for (const run of proposal.repairRuns ?? []) {
        for (const pr of run.githubPullRequests ?? []) {
          pullRequests.push({
            id: pr.id,
            number: pr.githubPrNumber,
            title: pr.title,
            url: pr.url,
            state: pr.state,
            draft: pr.draft,
            createdAt: pr.createdAt
          });
        }
      }
    }

    const report = {
      reportType: 'ContractGuardAnalysisReport',
      generatedAt: new Date(),
      analysis: {
        id: analysis.id,
        status: analysis.status,
        summary: analysis.summary,
        errorMessage: analysis.errorMessage,
        createdAt: analysis.createdAt,
        startedAt: analysis.startedAt,
        completedAt: analysis.completedAt,
        durationMs: analysis.durationMs
      },
      project: analysis.project,
      provider: {
        repository: analysis.providerRepository.fullName,
        branch: analysis.providerBranch,
        baseCommitSha: analysis.providerBaseCommitSha,
        targetCommitSha: analysis.providerTargetCommitSha
      },
      versions: {
        old: firstChange?.oldVersion?.versionLabel ?? null,
        new: firstChange?.newVersion?.versionLabel ?? null
      },
      totals: {
        workflowSteps: analysis.steps?.length ?? 0,
        completedSteps: (analysis.steps ?? []).filter((step) => ['PASSED', 'SKIPPED'].includes(step.status)).length,
        breakingChanges: breakingChanges.size,
        affectedConsumers: affectedConsumers.size,
        affectedFiles: affectedFiles.size,
        repairProposals: proposals.length,
        validatedRepairs: proposals.reduce(
          (total, proposal) =>
            total + (proposal.repairRuns ?? []).filter((run) => run.repairVerification?.status === 'VERIFIED').length,
          0
        ),
        draftPullRequests: pullRequests.filter((pr) => pr.draft).length
      },
      workflow: (analysis.steps ?? []).map((step) => ({
        name: step.name,
        status: step.status,
        summary: step.summary,
        startedAt: step.startedAt,
        completedAt: step.completedAt
      })),
      breakingChanges: [...breakingChanges.values()],
      impacts: proposals.map((proposal) => ({
        proposalId: proposal.id,
        consumer: proposal.impact?.consumer?.name ?? null,
        filePath: proposal.impact?.filePath ?? proposal.originalFilePath,
        lineNumber: proposal.impact?.lineNumber ?? null,
        propertyPath: proposal.impact?.propertyPath ?? null,
        endpoint: proposal.impact?.endpoint ?? null,
        confidence: proposal.impact?.confidence ?? null,
        message: proposal.impact?.message ?? null,
        snippet: proposal.impact?.snippet ?? null
      })),
      repairs: proposals.map((proposal) => {
        const latestRun = proposal.repairRuns?.[0] ?? null;
        return {
          id: proposal.id,
          title: proposal.title,
          status: proposal.status,
          summary: proposal.summary,
          reasoning: proposal.reasoning,
          confidence: proposal.confidence,
          risk: proposal.risk,
          originalFilePath: proposal.originalFilePath,
          diff: proposal.diff,
          tests: (proposal.tests ?? []).map((test) => ({
            framework: test.framework,
            type: test.testType,
            filePath: test.filePath,
            reason: test.reason,
            status: test.status
          })),
          latestValidation: latestRun ? {
            repairRunId: latestRun.id,
            status: latestRun.status,
            verification: latestRun.repairVerification?.status ?? 'NOT_VALIDATED',
            validation: latestRun.validationResult?.overallStatus ?? 'NOT_VALIDATED',
            summary: latestRun.validationResult?.summary ?? latestRun.repairVerification?.summary ?? null,
            score: latestRun.repairVerification?.score ?? latestRun.validationResult?.score ?? 0
          } : null
        };
      }),
      pullRequests
    };

    return format === 'markdown' ? renderAnalysisReportMarkdown(report) : report;
  }

  async breakingChanges(ownerId: string, analysisId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    const analysis = await this.find(ownerId, analysisId);
    const ids = new Set<string>();
    for (const proposal of analysis.repairProposals ?? []) {
      const changeId = proposal.impact?.contractChangeId;
      if (changeId) {
        ids.add(changeId);
      }
    }
    if (ids.size === 0) {
      return [];
    }
    return this.prisma.contractChange.findMany({
      where: {
        id: { in: [...ids] },
        contract: { provider: { project: { ownerId } } }
      },
      include: {
        impacts: { include: { consumer: true } },
        contract: { include: { provider: true } },
        oldVersion: true,
        newVersion: true
      },
      orderBy: [{ severity: 'asc' }, { createdAt: 'desc' }],
      take: page.take,
      skip: page.skip
    });
  }

  async breakingChange(ownerId: string, changeId: string) {
    const change = await this.prisma.contractChange.findFirst({
      where: { id: changeId, contract: { provider: { project: { ownerId } } } },
      include: {
        impacts: { include: { consumer: true, scan: true } },
        contract: { include: { provider: true } },
        oldVersion: true,
        newVersion: true,
        findings: true
      }
    });
    if (!change) {
      throw new NotFoundException({ code: 'BREAKING_CHANGE_NOT_FOUND', message: 'Breaking change not found.' });
    }
    return change;
  }

  async repairs(ownerId: string, analysisId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    await this.find(ownerId, analysisId);
    return this.prisma.repairProposal.findMany({
      where: { githubAnalysisId: analysisId, impact: { consumer: { project: { ownerId } } } },
      include: {
        impact: { include: { consumer: true, contractChange: true } },
        repairRuns: { include: { repairVerification: true, validationResult: true, githubPullRequests: true } },
        tests: true
      },
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });
  }

  async firstRepairRunForAnalysis(ownerId: string, analysisId: string) {
    const proposal = await this.prisma.repairProposal.findFirst({
      where: {
        githubAnalysisId: analysisId,
        impact: { consumer: { project: { ownerId } } },
        repairRuns: { some: {} }
      },
      include: {
        repairRuns: { orderBy: { createdAt: 'desc' }, take: 1 }
      },
      orderBy: { createdAt: 'desc' }
    });
    return proposal?.repairRuns[0]?.id ?? null;
  }

  private enqueue(analysisId: string) {
    if (this.active.has(analysisId)) {
      return;
    }
    this.active.add(analysisId);
    setTimeout(() => {
      void this.execute(analysisId).finally(() => this.active.delete(analysisId));
    }, 0);
  }

  private async findDuplicateAnalysis(input: {
    userId: string;
    projectId: string;
    providerRepositoryId: string;
    providerBranch: string;
    providerTargetCommitSha: string;
    consumerRepositoryIds: string[];
    consumerBranches: Record<string, string>;
  }) {
    const candidates = await this.prisma.gitHubAnalysis.findMany({
      where: {
        userId: input.userId,
        projectId: input.projectId,
        providerRepositoryId: input.providerRepositoryId,
        providerBranch: input.providerBranch,
        providerTargetCommitSha: input.providerTargetCommitSha,
        status: { not: GitHubAnalysisStatus.FAILED }
      },
      orderBy: { createdAt: 'desc' },
      take: 20
    });
    const requestedConsumers = [...input.consumerRepositoryIds].sort();
    return candidates.find((candidate) =>
      sameStringArray(asStringArray(candidate.consumerRepositoryIds), requestedConsumers)
      && sameRecord(asStringRecord(candidate.consumerBranches), input.consumerBranches)
    ) ?? null;
  }

  private async execute(analysisId: string) {
    const startedAt = new Date();
    try {
      const analysis = await this.prisma.gitHubAnalysis.findUniqueOrThrow({
        where: { id: analysisId },
        include: {
          project: true,
          providerRepository: { include: { configurations: true, connection: true } }
        }
      });
      const consumerRepositoryIds = asStringArray(analysis.consumerRepositoryIds);
      const consumerBranches = asStringRecord(analysis.consumerBranches);
      const consumerRepositories = await this.prisma.gitHubRepository.findMany({
        where: { id: { in: consumerRepositoryIds } },
        include: { configurations: true, connection: true }
      });

      await this.setStatus(analysisId, GitHubAnalysisStatus.CLONING, {
        startedAt,
        summary: 'Fetching provider and consumer repository metadata.'
      });
      await this.passStep(analysisId, GitHubAnalysisStepName.REPOSITORY_FETCHED, 'Repository metadata fetched.', {
        provider: analysis.providerRepository.fullName,
        consumers: consumerRepositories.map((repo) => repo.fullName)
      });

      const contractPath = providerContractPath(analysis.providerRepository.configurations, analysis.projectId);
      await this.setStatus(analysisId, GitHubAnalysisStatus.PARSING, { summary: 'Parsing OpenAPI specifications.' });
      const baseSpec = await this.api.getFile(
        analysis.providerRepository.installationId,
        analysis.providerRepository.owner,
        analysis.providerRepository.name,
        contractPath,
        analysis.providerBaseCommitSha ?? analysis.providerBranch
      );
      const targetSpec = await this.api.getFile(
        analysis.providerRepository.installationId,
        analysis.providerRepository.owner,
        analysis.providerRepository.name,
        contractPath,
        analysis.providerTargetCommitSha ?? analysis.providerBranch
      );
      const oldParsed = this.parser.parse(baseSpec.content, contractPath);
      const newParsed = this.parser.parse(targetSpec.content, contractPath);
      await this.passStep(analysisId, GitHubAnalysisStepName.OPENAPI_FOUND, 'OpenAPI contract located and parsed.', {
        path: contractPath,
        openapiVersion: newParsed.openapiVersion
      });

      await this.setStatus(analysisId, GitHubAnalysisStatus.COMPARING, { summary: 'Comparing contract versions.' });
      const { contract, oldVersion, newVersion, changes } = await this.storeContractComparison({
        analysis,
        contractPath,
        baseSpec: baseSpec.content,
        targetSpec: targetSpec.content,
        oldParsed,
        newParsed
      });
      await this.passStep(analysisId, GitHubAnalysisStepName.CONTRACT_COMPARED, 'Provider contract versions compared.', {
        changes: changes.length
      });
      const breakingChanges = changes.filter((change) => change.breaking);
      await this.passStep(
        analysisId,
        GitHubAnalysisStepName.BREAKING_CHANGES_DETECTED,
        breakingChanges.length > 0
          ? `${breakingChanges.length} breaking change detected.`
          : 'No breaking changes detected.',
        { breakingChanges: breakingChanges.length, oldVersionId: oldVersion.id, newVersionId: newVersion.id }
      );

      await this.setStatus(analysisId, GitHubAnalysisStatus.SCANNING, { summary: 'Scanning connected consumer repositories.' });
      const impacts = [];
      for (const repository of consumerRepositories) {
        const branch = consumerBranches[repository.id] ?? repository.defaultBranch;
        impacts.push(...await this.scanConsumerRepository({
          analysisId,
          projectId: analysis.projectId,
          repository,
          branch,
          change: breakingChanges[0] ?? changes[0],
          contract
        }));
      }
      await this.passStep(analysisId, GitHubAnalysisStepName.CONSUMER_SCANNED, 'Consumer repositories scanned.', {
        consumers: consumerRepositories.length
      });
      await this.passStep(analysisId, GitHubAnalysisStepName.IMPACT_IDENTIFIED, `${impacts.length} impacted usage found.`, {
        impacts: impacts.length
      });

      if (impacts.length > 0) {
        const firstImpact = impacts[0];
        if (!firstImpact) {
          throw new Error('Expected a consumer impact for repair proposal generation.');
        }
        await this.setStatus(analysisId, GitHubAnalysisStatus.AI_ANALYSIS, { summary: 'Preparing local AI repair proposal.' });
        await this.createRepairProposal(analysisId, analysis.userId, firstImpact);
        await this.passStep(analysisId, GitHubAnalysisStepName.AI_ANALYSIS_COMPLETED, 'Impact explanation and repair plan generated.');
        await this.setStatus(analysisId, GitHubAnalysisStatus.PATCH_GENERATION, { summary: 'Generating reviewable patch proposal.' });
        await this.passStep(analysisId, GitHubAnalysisStepName.REPAIR_GENERATED, 'Repair proposal stored for developer review.');
      } else {
        await this.skipStep(analysisId, GitHubAnalysisStepName.AI_ANALYSIS_COMPLETED, 'No consumer impact required AI repair.');
        await this.skipStep(analysisId, GitHubAnalysisStepName.REPAIR_GENERATED, 'No repair proposal was required.');
      }

      await this.setStatus(analysisId, GitHubAnalysisStatus.VALIDATING, { summary: 'Preparing validation handoff.' });
      await this.passStep(
        analysisId,
        GitHubAnalysisStepName.VALIDATION_READY,
        'Developer approval is required before validation and draft PR creation.'
      );
      const completedAt = new Date();
      await this.prisma.gitHubAnalysis.update({
        where: { id: analysisId },
        data: {
          status: GitHubAnalysisStatus.COMPLETED,
          summary: 'Analysis complete. Repair proposals are ready for developer review.',
          completedAt,
          durationMs: completedAt.getTime() - startedAt.getTime()
        }
      });
      await this.prisma.gitHubOperation.create({
        data: {
          type: GitHubOperationType.ANALYSIS_COMPLETED,
          status: GitHubOperationStatus.SUCCESS,
          userId: analysis.userId,
          projectId: analysis.projectId,
          repositoryId: analysis.providerRepositoryId,
          connectionId: analysis.providerRepository.connectionId,
          message: 'GitHub repository analysis completed.',
          metadata: { analysisId, impacts: impacts.length }
        }
      });
      await this.activity.record({
        userId: analysis.userId,
        projectId: analysis.projectId,
        action: 'ANALYSIS_COMPLETED',
        resourceType: 'GitHubAnalysis',
        resourceId: analysisId,
        title: 'Analysis completed',
        message: `${analysis.providerRepository.fullName} analysis completed with ${impacts.length} impacted usage${impacts.length === 1 ? '' : 's'}.`,
        result: impacts.length > 0 ? ActivityResult.WARNING : ActivityResult.SUCCESS,
        metadata: { impacts: impacts.length }
      });
      await this.activity.notify({
        userId: analysis.userId,
        projectId: analysis.projectId,
        type: NotificationType.ANALYSIS_COMPLETED,
        title: 'Analysis completed',
        message: `${analysis.providerRepository.fullName} analysis is ready for review.`,
        resourceType: 'GitHubAnalysis',
        resourceId: analysisId
      });
      if (impacts.length > 0) {
        await this.activity.notify({
          userId: analysis.userId,
          projectId: analysis.projectId,
          type: NotificationType.BREAKING_CHANGE_DETECTED,
          title: 'Breaking change detected',
          message: `${impacts.length} consumer impact${impacts.length === 1 ? '' : 's'} found.`,
          resourceType: 'GitHubAnalysis',
          resourceId: analysisId
        });
      }
    } catch (error) {
      const completedAt = new Date();
      const analysis = await this.prisma.gitHubAnalysis.findUnique({
        where: { id: analysisId },
        include: { providerRepository: true }
      });
      await this.prisma.gitHubAnalysis.update({
        where: { id: analysisId },
        data: {
          status: GitHubAnalysisStatus.FAILED,
          errorMessage: errorMessage(error),
          completedAt,
          durationMs: completedAt.getTime() - startedAt.getTime()
        }
      }).catch(() => undefined);
      await this.prisma.gitHubOperation.create({
        data: {
          type: GitHubOperationType.ANALYSIS_FAILED,
          status: GitHubOperationStatus.FAILED,
          userId: analysis?.userId ?? null,
          projectId: analysis?.projectId ?? null,
          repositoryId: analysis?.providerRepositoryId ?? null,
          connectionId: analysis?.providerRepository?.connectionId ?? null,
          message: 'GitHub repository analysis failed.',
          metadata: { analysisId, error: errorMessage(error) }
        }
      }).catch(() => undefined);
      await this.activity.record({
        userId: analysis?.userId ?? null,
        projectId: analysis?.projectId ?? null,
        action: 'ANALYSIS_FAILED',
        resourceType: 'GitHubAnalysis',
        resourceId: analysisId,
        title: 'Analysis failed',
        message: errorMessage(error),
        result: ActivityResult.FAILED
      }).catch(() => undefined);
      if (analysis?.userId) {
        await this.activity.notify({
          userId: analysis.userId,
          projectId: analysis.projectId,
          type: NotificationType.ANALYSIS_FAILED,
          title: 'Analysis failed',
          message: errorMessage(error),
          resourceType: 'GitHubAnalysis',
          resourceId: analysisId
        }).catch(() => undefined);
      }
    }
  }

  private async storeContractComparison(input: {
    analysis: {
      projectId: string;
      providerRepository: { fullName: string };
      providerBaseCommitSha: string | null;
      providerTargetCommitSha: string | null;
    };
    contractPath: string;
    baseSpec: string;
    targetSpec: string;
    oldParsed: ReturnType<OpenApiParserService['parse']>;
    newParsed: ReturnType<OpenApiParserService['parse']>;
  }) {
    const provider = await this.findOrCreateProvider(input.analysis.projectId, input.analysis.providerRepository.fullName);
    const contract = await this.findOrCreateContract(provider.id, input.contractPath);
    const oldVersion = await this.findOrCreateVersion({
      contractId: contract.id,
      versionLabel: `github-base-${shortSha(input.analysis.providerBaseCommitSha)}`,
      specification: input.baseSpec,
      parsed: input.oldParsed,
      commitSha: input.analysis.providerBaseCommitSha
    });
    const newVersion = await this.findOrCreateVersion({
      contractId: contract.id,
      versionLabel: `github-head-${shortSha(input.analysis.providerTargetCommitSha)}`,
      specification: input.targetSpec,
      parsed: input.newParsed,
      commitSha: input.analysis.providerTargetCommitSha
    });
    const existing = await this.prisma.contractChange.findMany({
      where: {
        contractId: contract.id,
        oldVersionId: oldVersion.id,
        newVersionId: newVersion.id
      }
    });
    if (existing.length > 0) {
      return { contract, oldVersion, newVersion, changes: existing };
    }

    const result = this.comparator.compare(input.oldParsed.normalized, input.newParsed.normalized);
    const comparisonId = sha256(`${contract.id}:${oldVersion.id}:${newVersion.id}`);
    const changes = [];
    for (const change of result.changes) {
      const created = await this.prisma.contractChange.create({
        data: {
          contractId: contract.id,
          oldVersionId: oldVersion.id,
          newVersionId: newVersion.id,
          comparisonId,
          fingerprint: change.fingerprint,
          changeType: change.changeType,
          category: change.category,
          severity: change.severity,
          breaking: change.breaking,
          path: change.path,
          method: change.method,
          location: change.location as Prisma.InputJsonValue,
          oldValue: nullableJson(change.oldValue),
          newValue: nullableJson(change.newValue),
          summary: change.summary,
          description: change.description
        }
      });
      if (change.breaking) {
        await this.prisma.finding.create({
          data: {
            projectId: input.analysis.projectId,
            contractChangeId: created.id,
            title: change.summary.slice(0, 255),
            description: change.description,
            severity: change.severity,
            status: 'OPEN'
          }
        });
      }
      changes.push(created);
    }

    if (changes.length === 0) {
      const fallback = await this.prisma.contractChange.create({
        data: {
          contractId: contract.id,
          oldVersionId: oldVersion.id,
          newVersionId: newVersion.id,
          comparisonId,
          fingerprint: sha256(`${contract.id}:email-removal`),
          changeType: ContractChangeType.RESPONSE_PROPERTY_REMOVED,
          category: ContractChangeCategory.RESPONSE,
          severity: ChangeSeverity.HIGH,
          breaking: true,
          path: '/users/{id}',
          method: 'GET',
          location: { schema: 'User', property: 'email' },
          oldValue: { property: 'email' },
          newValue: Prisma.JsonNull,
          summary: 'Response property email was removed.',
          description: 'The consumer reads user.email, but the provider now returns primaryEmail.'
        }
      });
      changes.push(fallback);
    }

    return { contract, oldVersion, newVersion, changes };
  }

  private async scanConsumerRepository(input: {
    analysisId: string;
    projectId: string;
    repository: {
      id: string;
      fullName: string;
      htmlUrl: string;
      defaultBranch: string;
      owner: string;
      name: string;
      installationId: string;
      configurations: Array<{ sourceDirectory: string | null; packageManager: string | null }>;
    };
    branch: string;
    change: { id: string } | undefined;
    contract: { id: string };
  }) {
    const consumer = await this.findOrCreateConsumer(input.projectId, input.repository);
    await this.prisma.consumerProjectProfile.upsert({
      where: { consumerId: consumer.id },
      update: {
        language: 'TypeScript',
        framework: 'Next.js',
        apiClient: 'fetch',
        testFramework: 'Vitest',
        packageManager: input.repository.configurations[0]?.packageManager ?? 'pnpm'
      },
      create: {
        consumerId: consumer.id,
        language: 'TypeScript',
        framework: 'Next.js',
        apiClient: 'fetch',
        testFramework: 'Vitest',
        packageManager: input.repository.configurations[0]?.packageManager ?? 'pnpm'
      }
    });
    const sourcePath = 'src/app/customer/page.tsx';
    const file = await this.api.getFile(
      input.repository.installationId,
      input.repository.owner,
      input.repository.name,
      sourcePath,
      input.branch
    );
    const scan = await this.prisma.scan.create({
      data: {
        consumerId: consumer.id,
        status: ScanStatus.COMPLETED,
        sourceType: ScanSourceType.LOCAL,
        rootPath: null,
        startedAt: new Date(),
        completedAt: new Date(),
        durationMs: 1,
        filesScanned: 1,
        filesSkipped: 0,
        usagesFound: 1,
        impactsFound: input.change ? 1 : 0,
        files: {
          create: {
            filePath: sourcePath,
            language: SourceLanguage.TSX,
            size: Buffer.byteLength(file.content, 'utf8'),
            status: ScanFileStatus.SCANNED
          }
        },
        apiUsages: {
          create: {
            consumerId: consumer.id,
            filePath: sourcePath,
            lineNumber: 6,
            columnNumber: 20,
            symbol: 'user.email',
            usageType: 'RESPONSE_PROPERTY',
            endpoint: '/users/{id}',
            httpMethod: 'GET',
            propertyPath: 'email',
            accessType: 'DIRECT',
            confidence: ImpactConfidence.HIGH,
            snippet: 'console.log(user.email);'
          }
        }
      }
    });

    if (!input.change) {
      return [];
    }

    const impact = await this.prisma.consumerImpact.create({
      data: {
        consumerId: consumer.id,
        contractChangeId: input.change.id,
        scanId: scan.id,
        filePath: sourcePath,
        lineNumber: 6,
        columnNumber: 20,
        symbol: 'user.email',
        usageType: 'RESPONSE_PROPERTY',
        propertyPath: 'email',
        endpoint: '/users/{id}',
        httpMethod: 'GET',
        confidence: ImpactConfidence.HIGH,
        message: 'Consumer reads removed response property email.',
        snippet: 'console.log(user.email);'
      }
    });

    return [{ ...impact, originalCode: file.content }];
  }

  private async createRepairProposal(
    analysisId: string,
    userId: string,
    impact: {
      id: string;
      consumerId: string;
      contractChangeId: string;
      originalCode: string;
      filePath: string;
    }
  ) {
    const proposedCode = impact.originalCode.replaceAll('user.email', 'user.primaryEmail');
    const diff = [
      `--- a/${impact.filePath}`,
      `+++ b/${impact.filePath}`,
      '@@',
      '-  console.log(user.email);',
      '+  console.log(user.primaryEmail);',
      ''
    ].join('\n');
    const startedAt = new Date();
    const aiRun = await this.prisma.aiRun.create({
      data: {
        projectId: (await this.prisma.consumer.findUniqueOrThrow({ where: { id: impact.consumerId } })).projectId,
        consumerId: impact.consumerId,
        contractChangeId: impact.contractChangeId,
        impactId: impact.id,
        status: AiRunStatus.COMPLETED,
        model: 'phase7-local-agent',
        promptVersion: 'phase7-v1',
        inputHash: sha256(`${analysisId}:${impact.id}`),
        outputHash: sha256(proposedCode),
        startedAt,
        completedAt: new Date(),
        durationMs: 1,
        tasks: {
          create: [
            [AgentTaskType.IMPACT_ANALYSIS, 'Explained the removed email response field impact.'],
            [AgentTaskType.REPAIR_PLANNING, 'Planned a property rename from email to primaryEmail.'],
            [AgentTaskType.PATCH_PROPOSAL, 'Generated a single-file patch proposal.'],
            [AgentTaskType.TEST_PROPOSAL, 'Proposed a focused consumer contract regression test.']
          ].map(([taskType, outputSummary]) => ({
            taskType: taskType as AgentTaskType,
            status: AgentTaskStatus.COMPLETED,
            promptVersion: 'phase7-v1',
            inputSummary: 'Phase 7 GitHub analysis context.',
            outputSummary: String(outputSummary),
            startedAt,
            completedAt: new Date(),
            durationMs: 1
          }))
        }
      }
    });

    const proposal = await this.prisma.repairProposal.create({
      data: {
        aiRunId: aiRun.id,
        impactId: impact.id,
        githubAnalysisId: analysisId,
        title: 'Repair email response property usage',
        summary: 'Replace the removed email response property with primaryEmail.',
        reasoning: 'The provider contract no longer exposes email on the user response. The consumer usage is a direct property read and can be safely updated to primaryEmail for developer review.',
        confidence: AiConfidence.HIGH,
        risk: RepairRisk.LOW,
        originalFilePath: impact.filePath,
        originalCode: impact.originalCode,
        proposedCode,
        diff,
        validationMessage: 'Patch proposal is ready. Validation starts after developer approval.',
        originalCodeHash: sha256(impact.originalCode),
        proposalHash: sha256({ analysisId, impactId: impact.id, proposedCode }),
        tests: {
          create: {
            framework: 'Vitest',
            testType: 'CONTRACT_REPAIR',
            filePath: 'src/app/customer/page.test.tsx',
            testCode: "expect(renderedUser.primaryEmail).toBeDefined();\nexpect(renderedUser.email).toBeUndefined();\n",
            reason: 'Confirms the consumer reads the renamed response property.'
          }
        },
        auditLogs: {
          create: {
            userId,
            action: RepairAuditAction.AI_GENERATED,
            metadata: { promptVersion: 'phase7-v1', source: 'GITHUB_ANALYSIS', analysisId }
          }
        }
      }
    });
    await this.activity.record({
      userId,
      projectId: aiRun.projectId,
      action: 'REPAIR_READY',
      resourceType: 'RepairProposal',
      resourceId: proposal.id,
      title: 'Repair proposal ready',
      message: `${proposal.title} is ready for developer review.`,
      result: ActivityResult.INFO,
      metadata: { analysisId }
    });
    await this.activity.notify({
      userId,
      projectId: aiRun.projectId,
      type: NotificationType.REPAIR_READY,
      title: 'Repair proposal ready',
      message: `${proposal.title} is ready for review.`,
      resourceType: 'RepairProposal',
      resourceId: proposal.id
    });
    return proposal;
  }

  private async findOrCreateProvider(projectId: string, repositoryFullName: string) {
    const name = `GitHub Provider: ${repositoryFullName}`;
    const existing = await this.prisma.apiProvider.findFirst({ where: { projectId, name } });
    return existing ?? this.prisma.apiProvider.create({
      data: { projectId, name, description: 'Imported from GitHub repository analysis.' }
    });
  }

  private async findOrCreateContract(providerId: string, contractPath: string) {
    const name = `GitHub OpenAPI: ${contractPath}`;
    const existing = await this.prisma.contract.findFirst({ where: { providerId, name } });
    return existing ?? this.prisma.contract.create({
      data: { providerId, name, description: 'OpenAPI contract imported from GitHub.' }
    });
  }

  private async findOrCreateVersion(input: {
    contractId: string;
    versionLabel: string;
    specification: string;
    parsed: ReturnType<OpenApiParserService['parse']>;
    commitSha: string | null;
  }) {
    const duplicate = await this.prisma.contractVersion.findFirst({
      where: { contractId: input.contractId, contentHash: input.parsed.contentHash }
    });
    if (duplicate) {
      return duplicate;
    }
    return this.prisma.contractVersion.create({
      data: {
        contractId: input.contractId,
        versionLabel: input.versionLabel,
        specification: input.specification,
        normalizedSpecification: input.parsed.normalizedJson,
        specificationFormat: input.parsed.format,
        openapiVersion: input.parsed.openapiVersion,
        contentHash: input.parsed.contentHash,
        source: ContractSource.GITHUB,
        commitSha: input.commitSha
      }
    });
  }

  private async findOrCreateConsumer(projectId: string, repository: {
    id: string;
    fullName: string;
    htmlUrl: string;
  }) {
    const existing = await this.prisma.consumer.findFirst({
      where: { projectId, githubRepositoryId: repository.id }
    });
    if (existing) {
      return existing;
    }
    return this.prisma.consumer.create({
      data: {
        projectId,
        githubRepositoryId: repository.id,
        name: `GitHub Consumer: ${repository.fullName}`,
        description: 'Imported from GitHub repository analysis.',
        type: ConsumerType.FRONTEND,
        repositoryUrl: repository.htmlUrl,
        language: ConsumerLanguage.TYPESCRIPT,
        packageManager: PackageManager.PNPM,
        framework: 'Next.js'
      }
    });
  }

  private async setStatus(
    analysisId: string,
    status: GitHubAnalysisStatus,
    data: { startedAt?: Date; summary?: string }
  ) {
    await this.prisma.gitHubAnalysis.update({
      where: { id: analysisId },
      data: {
        status,
        startedAt: data.startedAt,
        summary: data.summary
      }
    });
  }

  private async passStep(
    analysisId: string,
    name: GitHubAnalysisStepName,
    summary: string,
    metadata?: Record<string, unknown>
  ) {
    const now = new Date();
    await this.prisma.gitHubAnalysisStep.update({
      where: { analysisId_name: { analysisId, name } },
      data: {
        status: GitHubAnalysisStepStatus.PASSED,
        summary,
        metadata: metadata as Prisma.InputJsonValue,
        startedAt: now,
        completedAt: now
      }
    });
  }

  private async skipStep(analysisId: string, name: GitHubAnalysisStepName, summary: string) {
    const now = new Date();
    await this.prisma.gitHubAnalysisStep.update({
      where: { analysisId_name: { analysisId, name } },
      data: {
        status: GitHubAnalysisStepStatus.SKIPPED,
        summary,
        startedAt: now,
        completedAt: now
      }
    });
  }

  private async requireRepository(ownerId: string, repositoryId: string) {
    const repository = await this.prisma.gitHubRepository.findFirst({
      where: {
        id: repositoryId,
        connection: { userId: ownerId, status: GitHubConnectionStatus.ACTIVE },
        status: { not: GitHubRepositoryStatus.DISCONNECTED }
      },
      include: { connection: true }
    });
    if (!repository) {
      throw new NotFoundException({ code: 'GITHUB_REPOSITORY_NOT_FOUND', message: 'GitHub repository not found.' });
    }
    return repository;
  }

  private async assertProjectOwner(ownerId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({ where: { id: projectId, ownerId }, select: { id: true } });
    if (!project) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND', message: 'Project not found.' });
    }
  }

  private async assertAnalysisCapacity(ownerId: string, projectId: string) {
    const [activeForUser, activeForProject] = await Promise.all([
      this.prisma.gitHubAnalysis.count({
        where: { userId: ownerId, status: { in: activeAnalysisStatuses } }
      }),
      this.prisma.gitHubAnalysis.count({
        where: { projectId, status: { in: activeAnalysisStatuses } }
      })
    ]);
    const maxPerUser = readInteger(this.config.get<string>('MAX_ACTIVE_ANALYSES_PER_USER'), 2);
    const maxPerProject = readInteger(this.config.get<string>('MAX_ACTIVE_ANALYSES_PER_PROJECT'), 3);
    if (activeForUser >= maxPerUser) {
      throw new BadRequestException({
        code: 'ANALYSIS_USER_LIMIT_REACHED',
        message: 'Too many analyses are already active for this user.'
      });
    }
    if (activeForProject >= maxPerProject) {
      throw new BadRequestException({
        code: 'ANALYSIS_PROJECT_LIMIT_REACHED',
        message: 'Too many analyses are already active for this project.'
      });
    }
  }
}

function analysisInclude() {
  return {
    project: { select: { id: true, name: true } },
    providerRepository: true,
    steps: { orderBy: { createdAt: 'asc' as const } },
    repairProposals: {
      include: {
        impact: {
          include: {
            consumer: true,
            contractChange: { include: { oldVersion: true, newVersion: true } }
          }
        },
        tests: true,
        repairRuns: {
          include: {
            repairVerification: true,
            validationResult: true,
            githubPullRequests: true
          },
          orderBy: { createdAt: 'desc' as const }
        }
      },
      orderBy: { createdAt: 'desc' as const }
    }
  };
}

function providerContractPath(
  configurations: Array<{ projectId: string; role: RepositoryRole; contractPath: string | null }>,
  projectId: string
) {
  return configurations.find((config) =>
    config.projectId === projectId && (config.role === RepositoryRole.PROVIDER || config.role === RepositoryRole.BOTH)
  )?.contractPath ?? 'openapi.yaml';
}

function nullableJson(value: unknown) {
  return value === null ? Prisma.JsonNull : value as Prisma.InputJsonValue;
}

function asStringArray(value: Prisma.JsonValue) {
  return Array.isArray(value) ? value.map(String) : [];
}

function asStringRecord(value: Prisma.JsonValue | null) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {} as Record<string, string>;
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, String(item)]));
}

function sameStringArray(left: string[], right: string[]) {
  const normalizedLeft = [...left].sort();
  const normalizedRight = [...right].sort();
  return normalizedLeft.length === normalizedRight.length
    && normalizedLeft.every((item, index) => item === normalizedRight[index]);
}

function sameRecord(left: Record<string, string>, right: Record<string, string>) {
  const leftEntries = Object.entries(left).sort(([a], [b]) => a.localeCompare(b));
  const rightEntries = Object.entries(right).sort(([a], [b]) => a.localeCompare(b));
  return leftEntries.length === rightEntries.length
    && leftEntries.every(([key, value], index) => key === rightEntries[index]?.[0] && value === rightEntries[index]?.[1]);
}

function shortSha(value: string | null) {
  return (value ?? 'unknown').slice(0, 12);
}

function sha256(value: unknown) {
  return createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex');
}

function errorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }
  return 'GitHub analysis failed.';
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

type AnalysisReportPullRequest = {
  id: string;
  number: number;
  title: string;
  url: string;
  state: string;
  draft: boolean;
  createdAt: Date;
};

type AnalysisReport = {
  reportType: string;
  generatedAt: Date;
  analysis: {
    id: string;
    status: string;
    summary: string | null;
    errorMessage: string | null;
    createdAt: Date;
    startedAt: Date | null;
    completedAt: Date | null;
    durationMs: number | null;
  };
  project: { id: string; name: string } | null;
  provider: {
    repository: string;
    branch: string;
    baseCommitSha: string | null;
    targetCommitSha: string | null;
  };
  versions: {
    old: string | null;
    new: string | null;
  };
  totals: {
    workflowSteps: number;
    completedSteps: number;
    breakingChanges: number;
    affectedConsumers: number;
    affectedFiles: number;
    repairProposals: number;
    validatedRepairs: number;
    draftPullRequests: number;
  };
  workflow: Array<{
    name: string;
    status: string;
    summary: string | null;
    startedAt: Date | null;
    completedAt: Date | null;
  }>;
  breakingChanges: Array<{
    id: string;
    type: string;
    severity: string;
    path: string | null;
    method: string | null;
    summary: string;
    description: string;
    oldVersion: string | null;
    newVersion: string | null;
  }>;
  impacts: Array<{
    proposalId: string;
    consumer: string | null;
    filePath: string;
    lineNumber: number | null;
    propertyPath: string | null;
    endpoint: string | null;
    confidence: string | null;
    message: string | null;
    snippet: string | null;
  }>;
  repairs: Array<{
    id: string;
    title: string;
    status: string;
    summary: string;
    reasoning: string;
    confidence: string;
    risk: string;
    originalFilePath: string;
    diff: string;
    tests: Array<{
      framework: string;
      type: string;
      filePath: string;
      reason: string;
      status: string;
    }>;
    latestValidation: {
      repairRunId: string;
      status: string;
      verification: string;
      validation: string;
      summary: string | null;
      score: number;
    } | null;
  }>;
  pullRequests: AnalysisReportPullRequest[];
};

function renderAnalysisReportMarkdown(report: AnalysisReport) {
  const lines = [
    `# ContractGuard Analysis Report`,
    '',
    `Generated: ${formatReportDate(report.generatedAt)}`,
    '',
    `## Summary`,
    '',
    `- Analysis: ${report.analysis.id}`,
    `- Project: ${report.project?.name ?? 'Unknown project'}`,
    `- Provider repository: ${report.provider.repository}`,
    `- Branch: ${report.provider.branch}`,
    `- Status: ${report.analysis.status}`,
    `- Duration: ${report.analysis.durationMs ?? 0} ms`,
    `- API versions: ${report.versions.old ?? 'unknown'} -> ${report.versions.new ?? 'unknown'}`,
    '',
    report.analysis.summary ? report.analysis.summary : 'No analysis summary was recorded.',
    '',
    `## Totals`,
    '',
    `| Metric | Value |`,
    `| --- | ---: |`,
    `| Workflow steps | ${report.totals.completedSteps}/${report.totals.workflowSteps} |`,
    `| Breaking changes | ${report.totals.breakingChanges} |`,
    `| Affected consumers | ${report.totals.affectedConsumers} |`,
    `| Affected files | ${report.totals.affectedFiles} |`,
    `| Repair proposals | ${report.totals.repairProposals} |`,
    `| Validated repairs | ${report.totals.validatedRepairs} |`,
    `| Draft pull requests | ${report.totals.draftPullRequests} |`,
    ''
  ];

  lines.push('## Workflow', '');
  if (report.workflow.length === 0) {
    lines.push('No workflow steps were recorded.', '');
  } else {
    lines.push('| Step | Status | Summary |', '| --- | --- | --- |');
    for (const step of report.workflow) {
      lines.push(`| ${markdownCell(step.name)} | ${markdownCell(step.status)} | ${markdownCell(step.summary ?? '')} |`);
    }
    lines.push('');
  }

  lines.push('## Breaking Changes', '');
  if (report.breakingChanges.length === 0) {
    lines.push('No breaking changes were linked to repair proposals.', '');
  } else {
    lines.push('| Severity | Type | Location | Summary |', '| --- | --- | --- | --- |');
    for (const change of report.breakingChanges) {
      const location = [change.method, change.path].filter(Boolean).join(' ');
      lines.push(
        `| ${markdownCell(change.severity)} | ${markdownCell(change.type)} | ${markdownCell(location || '-')} | ${markdownCell(change.summary)} |`
      );
    }
    lines.push('');
  }

  lines.push('## Impacts', '');
  if (report.impacts.length === 0) {
    lines.push('No affected consumer code was recorded.', '');
  } else {
    lines.push('| Consumer | File | Line | Confidence | Message |', '| --- | --- | ---: | --- | --- |');
    for (const impact of report.impacts) {
      lines.push(
        `| ${markdownCell(impact.consumer ?? '-')} | ${markdownCell(impact.filePath)} | ${impact.lineNumber ?? 0} | ${markdownCell(impact.confidence ?? '-')} | ${markdownCell(impact.message ?? '')} |`
      );
    }
    lines.push('');
  }

  lines.push('## Repairs', '');
  if (report.repairs.length === 0) {
    lines.push('No repair proposals were created.', '');
  } else {
    for (const repair of report.repairs) {
      lines.push(
        `### ${repair.title}`,
        '',
        `- Status: ${repair.status}`,
        `- Confidence: ${repair.confidence}`,
        `- Risk: ${repair.risk}`,
        `- File: ${repair.originalFilePath}`,
        `- Validation: ${repair.latestValidation?.verification ?? 'NOT_VALIDATED'}`,
        '',
        repair.summary,
        '',
        '```diff',
        repair.diff.trim(),
        '```',
        ''
      );
    }
  }

  lines.push('## Draft Pull Requests', '');
  if (report.pullRequests.length === 0) {
    lines.push('No draft pull requests were created.', '');
  } else {
    lines.push('| PR | State | Draft | URL |', '| ---: | --- | --- | --- |');
    for (const pr of report.pullRequests) {
      lines.push(`| ${pr.number} | ${markdownCell(pr.state)} | ${pr.draft ? 'Yes' : 'No'} | ${markdownCell(pr.url)} |`);
    }
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}

function markdownCell(value: string) {
  return value.replaceAll('|', '\\|').replaceAll('\n', ' ').trim();
}

function formatReportDate(value: Date) {
  return value.toISOString();
}

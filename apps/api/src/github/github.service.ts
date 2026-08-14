import {
  BadRequestException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ActivityResult,
  GitHubCheckConclusion,
  GitHubCheckRunStatus,
  GitHubConnectionStatus,
  GitHubOperationStatus,
  GitHubOperationType,
  GitHubPullRequestStatus,
  GitHubRepairBranchStatus,
  GitHubRepositoryStatus,
  NotificationType,
  PatchApplicationStatus,
  Prisma,
  RepairRunStatus,
  RepairVerificationStatus,
  RepositoryRole
} from '@prisma/client';
import { createHmac, createHash, randomBytes, timingSafeEqual } from 'crypto';
import { basename, extname, isAbsolute, normalize, sep } from 'path';
import { ActivityService } from '../activity/activity.service';
import { PaginationInput, parsePagination } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { EncryptionService } from '../security/encryption.service';
import { applyUnifiedDiff, parsePatchFiles } from '../validation/patch-application.service';
import { ConnectGitHubDto } from './dto/connect-github.dto';
import { ConnectRepositoryDto } from './dto/connect-repository.dto';
import { GitHubAnalysisService } from './github-analysis.service';
import { GitHubApiClientService } from './github-api-client.service';
import { GitHubCheckInfo } from './github.types';

const allowedPatchExtensions = new Set(['.ts', '.tsx', '.js', '.jsx']);
const deniedSegments = new Set(['.git', 'node_modules']);

@Injectable()
export class GitHubService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly api: GitHubApiClientService,
    private readonly analysis: GitHubAnalysisService,
    private readonly activity: ActivityService,
    private readonly encryption: EncryptionService
  ) {}

  status() {
    return this.api.status();
  }

  connectUrl(ownerId: string) {
    return this.api.connectUrl(this.createConnectState(ownerId));
  }

  settingsRedirectUrl(result: 'connected' | 'cancelled' = 'connected') {
    const base = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
    const url = new URL('/settings/integrations/github', base);
    url.searchParams.set('github', result);
    return url.toString();
  }

  async connection(ownerId: string) {
    const connection = await this.prisma.gitHubConnection.findFirst({
      where: { userId: ownerId, status: GitHubConnectionStatus.ACTIVE },
      include: {
        repositories: { orderBy: { fullName: 'asc' } },
        _count: { select: { repositories: true } }
      },
      orderBy: { connectedAt: 'desc' }
    });
    return connection ? safeConnection(connection) : null;
  }

  async connect(ownerId: string, dto: ConnectGitHubDto) {
    const installationId = dto.installationId ?? this.config.get<string>('GITHUB_MOCK_INSTALLATION_ID') ?? 'mock-installation';
    const githubUsername = dto.username ?? this.config.get<string>('GITHUB_MOCK_USERNAME') ?? 'contractguard-demo';
    const encryptedAccessToken = this.encryption.encrypt(dto.accessToken);
    const accessTokenDigest = this.encryption.digest(dto.accessToken);
    const tokenExpiresAt = parseOptionalDate(dto.tokenExpiresAt);
    const connection = await this.prisma.gitHubConnection.upsert({
      where: {
        userId_installationId: {
          userId: ownerId,
          installationId
        }
      },
      update: {
        githubUserId: dto.githubUserId ?? null,
        githubUsername,
        ...(encryptedAccessToken ? { encryptedAccessToken, accessTokenDigest, tokenExpiresAt } : {}),
        status: GitHubConnectionStatus.ACTIVE,
        connectedAt: new Date()
      },
      create: {
        userId: ownerId,
        githubUserId: dto.githubUserId ?? null,
        githubUsername,
        installationId,
        encryptedAccessToken,
        accessTokenDigest,
        tokenExpiresAt,
        status: GitHubConnectionStatus.ACTIVE
      },
      include: { repositories: true }
    });
    await this.audit({
      type: GitHubOperationType.CONNECT,
      status: GitHubOperationStatus.SUCCESS,
      userId: ownerId,
      connectionId: connection.id,
      message: 'GitHub mock connection created.'
    });
    await this.syncRepositories(ownerId);
    return this.connection(ownerId);
  }

  async connectInstallation(ownerId: string, input: {
    installationId?: string;
    setupAction?: string;
    state?: string;
  }) {
    if (!input.installationId) {
      throw new BadRequestException({
        code: 'GITHUB_INSTALLATION_ID_MISSING',
        message: 'GitHub did not return an installation_id.'
      });
    }
    this.verifyConnectState(input.state, ownerId);

    const installation = await this.api.getInstallation(input.installationId);
    const connection = await this.prisma.gitHubConnection.upsert({
      where: {
        userId_installationId: {
          userId: ownerId,
          installationId: installation.installationId
        }
      },
      update: {
        githubUserId: installation.accountId,
        githubUsername: installation.accountLogin,
        encryptedAccessToken: null,
        accessTokenDigest: null,
        tokenExpiresAt: null,
        status: GitHubConnectionStatus.ACTIVE,
        connectedAt: new Date()
      },
      create: {
        userId: ownerId,
        githubUserId: installation.accountId,
        githubUsername: installation.accountLogin,
        installationId: installation.installationId,
        status: GitHubConnectionStatus.ACTIVE
      }
    });

    await this.audit({
      type: GitHubOperationType.CONNECT,
      status: GitHubOperationStatus.SUCCESS,
      userId: ownerId,
      connectionId: connection.id,
      message: 'GitHub App installation connected.',
      metadata: {
        setupAction: input.setupAction ?? null,
        accountType: installation.accountType,
        accountUrl: installation.htmlUrl
      }
    });
    await this.syncRepositories(ownerId);
    return this.connection(ownerId);
  }

  async disconnect(ownerId: string) {
    const connection = await this.requireConnection(ownerId);
    await this.prisma.$transaction([
      this.prisma.gitHubRepository.updateMany({
        where: { connectionId: connection.id },
        data: { status: GitHubRepositoryStatus.DISCONNECTED }
      }),
      this.prisma.gitHubConnection.update({
        where: { id: connection.id },
        data: { status: GitHubConnectionStatus.DISCONNECTED }
      }),
      this.prisma.gitHubOperation.create({
        data: {
          type: GitHubOperationType.DISCONNECT,
          status: GitHubOperationStatus.SUCCESS,
          userId: ownerId,
          connectionId: connection.id,
          message: 'GitHub connection disconnected.'
        }
      })
    ]);
    return { success: true };
  }

  async syncRepositories(ownerId: string) {
    const connection = await this.requireConnection(ownerId);
    await this.syncConnectionRepositories(connection.id, ownerId);
    return this.repositories(ownerId);
  }

  private async syncConnectionRepositories(connectionId: string, ownerId?: string | null) {
    const connection = await this.prisma.gitHubConnection.findUniqueOrThrow({
      where: { id: connectionId }
    });
    const now = new Date();
    const repositories = await this.api.listRepositories(connection.installationId);
    const seenRepositoryIds = repositories.map((repo) => repo.githubRepositoryId).filter(Boolean);

    for (const repo of repositories) {
      await this.prisma.gitHubRepository.upsert({
        where: {
          connectionId_githubRepositoryId: {
            connectionId: connection.id,
            githubRepositoryId: repo.githubRepositoryId
          }
        },
        update: {
          owner: repo.owner,
          name: repo.name,
          fullName: repo.fullName,
          htmlUrl: repo.htmlUrl,
          cloneUrl: repo.cloneUrl,
          defaultBranch: repo.defaultBranch,
          private: repo.private,
          visibility: repo.visibility,
          language: repo.language,
          description: repo.description,
          installationId: connection.installationId,
          status: GitHubRepositoryStatus.SYNCED,
          lastSyncedAt: now
        },
        create: {
          connectionId: connection.id,
          githubRepositoryId: repo.githubRepositoryId,
          owner: repo.owner,
          name: repo.name,
          fullName: repo.fullName,
          htmlUrl: repo.htmlUrl,
          cloneUrl: repo.cloneUrl,
          defaultBranch: repo.defaultBranch,
          private: repo.private,
          visibility: repo.visibility,
          language: repo.language,
          description: repo.description,
          installationId: connection.installationId,
          status: GitHubRepositoryStatus.SYNCED,
          lastSyncedAt: now
        }
      });
    }

    if (seenRepositoryIds.length > 0) {
      await this.prisma.gitHubRepository.updateMany({
        where: {
          connectionId: connection.id,
          githubRepositoryId: { notIn: seenRepositoryIds }
        },
        data: { status: GitHubRepositoryStatus.DISCONNECTED, lastSyncedAt: now }
      });
    } else {
      await this.prisma.gitHubRepository.updateMany({
        where: { connectionId: connection.id },
        data: { status: GitHubRepositoryStatus.DISCONNECTED, lastSyncedAt: now }
      });
    }

    await this.prisma.gitHubConnection.update({
      where: { id: connection.id },
      data: { lastSyncedAt: now }
    });
    if (ownerId) {
      await this.audit({
        type: GitHubOperationType.SYNC_REPOSITORIES,
        status: GitHubOperationStatus.SUCCESS,
        userId: ownerId,
        connectionId: connection.id,
        message: 'GitHub repositories synchronized.',
        metadata: { count: repositories.length }
      });
    }
  }

  async repositories(ownerId: string) {
    const connection = await this.connection(ownerId);
    if (!connection) {
      return [];
    }
    return this.prisma.gitHubRepository.findMany({
      where: { connectionId: connection.id },
      include: { configurations: true },
      orderBy: { fullName: 'asc' }
    });
  }

  async connectRepository(ownerId: string, repositoryId: string, dto: ConnectRepositoryDto) {
    assertSafeRepositoryPath(dto.contractPath, 'contractPath');
    assertSafeRepositoryPath(dto.sourceDirectory, 'sourceDirectory', { allowDirectory: true });
    const [repository, project] = await Promise.all([
      this.requireRepository(ownerId, repositoryId),
      this.prisma.project.findFirst({
        where: { id: dto.projectId, ownerId },
        select: { id: true }
      })
    ]);
    if (!project) {
      throw new NotFoundException({
        code: 'PROJECT_NOT_FOUND',
        message: 'Project not found.'
      });
    }

    const configuration = await this.prisma.repositoryConfiguration.upsert({
      where: {
        githubRepositoryId_projectId_role: {
          githubRepositoryId: repository.id,
          projectId: project.id,
          role: dto.role
        }
      },
      update: {
        contractPath: dto.contractPath ?? null,
        sourceDirectory: dto.sourceDirectory ?? null,
        packageManager: dto.packageManager ?? null,
        baseBranch: dto.baseBranch ?? repository.defaultBranch,
        validationConfig: jsonInput(dto.validationConfig)
      },
      create: {
        githubRepositoryId: repository.id,
        projectId: project.id,
        role: dto.role,
        contractPath: dto.contractPath ?? null,
        sourceDirectory: dto.sourceDirectory ?? null,
        packageManager: dto.packageManager ?? null,
        baseBranch: dto.baseBranch ?? repository.defaultBranch,
        validationConfig: jsonInput(dto.validationConfig)
      }
    });

    await this.prisma.project.update({
      where: { id: project.id },
      data: { githubRepositoryId: repository.id }
    });
    await this.audit({
      type: GitHubOperationType.CONNECT_REPOSITORY,
      status: GitHubOperationStatus.SUCCESS,
      userId: ownerId,
      projectId: project.id,
      connectionId: repository.connectionId,
      repositoryId: repository.id,
      message: 'GitHub repository connected to project.',
      metadata: { role: dto.role }
    });
    return configuration;
  }

  async projectSummary(ownerId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, ownerId },
      include: {
        githubRepository: true,
        repositoryConfigs: { include: { githubRepository: true } }
      }
    });
    if (!project) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND', message: 'Project not found.' });
    }
    const [openPrs, verifiedRepairs, failedOperations] = await Promise.all([
      this.prisma.gitHubPullRequest.count({
        where: {
          repairRun: { projectId },
          state: { in: [GitHubPullRequestStatus.OPEN, GitHubPullRequestStatus.DRAFT] }
        }
      }),
      this.prisma.repairVerification.count({
        where: { status: RepairVerificationStatus.VERIFIED, repairRun: { projectId } }
      }),
      this.prisma.gitHubOperation.count({
        where: { projectId, status: { in: [GitHubOperationStatus.BLOCKED, GitHubOperationStatus.FAILED] } }
      })
    ]);
    return {
      projectId,
      connected: Boolean(project.githubRepository),
      primaryRepository: project.githubRepository,
      repositories: project.repositoryConfigs.map((config) => config.githubRepository),
      openContractGuardPrs: openPrs,
      verifiedRepairs,
      failedGitHubOperations: failedOperations
    };
  }

  async createDraftPullRequest(ownerId: string, repairRunId: string) {
    const existing = await this.prisma.gitHubPullRequest.findFirst({
      where: { repairRunId, repairRun: { project: { ownerId } } },
      include: pullRequestInclude()
    });
    if (existing) {
      return existing;
    }

    const run = await this.prisma.repairRun.findFirst({
      where: { id: repairRunId, project: { ownerId } },
      include: repairRunForGithubInclude()
    });
    if (!run) {
      throw new NotFoundException({ code: 'REPAIR_RUN_NOT_FOUND', message: 'Repair run not found.' });
    }

    const repository = await this.repositoryForRepairRun(ownerId, run);
    const blocked = (code: string, message: string) => this.blockPr(ownerId, run.id, repository?.id ?? null, code, message);

    if (run.status !== RepairRunStatus.COMPLETED || run.repairVerification?.status !== RepairVerificationStatus.VERIFIED) {
      throw await blocked('REPAIR_NOT_VERIFIED', 'Only verified repair runs can create a draft pull request.');
    }
    if (!run.patchApplication || run.patchApplication.status !== PatchApplicationStatus.APPLIED) {
      throw await blocked('PATCH_NOT_APPLIED', 'The verified patch was not applied successfully.');
    }
    const patchHash = sha256(run.repairProposal.diff);
    if (run.validatedPatchHash && run.validatedPatchHash !== patchHash) {
      throw await blocked('PATCH_HASH_MISMATCH', 'The repair patch no longer matches the validated patch.');
    }
    if (run.patchApplication.patchHash && run.patchApplication.patchHash !== patchHash) {
      throw await blocked('PATCH_HASH_MISMATCH', 'The repair patch no longer matches the applied validation patch.');
    }
    if (
      run.validatedContractVersionId &&
      run.validatedContractVersionId !== run.repairProposal.impact.contractChange.newVersionId
    ) {
      throw await blocked('CONTRACT_VERSION_CHANGED', 'The contract version changed after validation.');
    }
    if (!repository) {
      throw await blocked('GITHUB_REPOSITORY_NOT_CONNECTED', 'No connected GitHub repository is available for this repair.');
    }
    if (repository.connection.status !== GitHubConnectionStatus.ACTIVE || repository.status === GitHubRepositoryStatus.DISCONNECTED) {
      throw await blocked('GITHUB_CONNECTION_INACTIVE', 'GitHub is not connected for this repository.');
    }

    const baseBranch = await this.baseBranchForRun(run.projectId, repository.id, repository.defaultBranch);
    const base = await this.api.getBranch(repository.installationId, repository.owner, repository.name, baseBranch);
    if (run.validatedSourceCommitSha && run.validatedSourceCommitSha !== base.sha) {
      throw await blocked('STALE_REPOSITORY', 'Repository changed after validation.');
    }

    const patchFiles = parsePatchFiles(run.repairProposal.diff, run.repairProposal.originalFilePath);
    const maxFiles = readInteger(this.config.get<string>('MAX_GITHUB_PATCH_FILES'), readInteger(this.config.get<string>('MAX_PATCH_FILES'), 3));
    if (patchFiles.length === 0 || patchFiles.length > maxFiles) {
      throw await blocked('PATCH_FILE_LIMIT', 'The verified patch changes too many files for GitHub automation.');
    }

    const files = [];
    for (const file of patchFiles) {
      const safePath = validatePatchPath(file.path);
      if (!safePath.valid) {
        throw await blocked('UNSAFE_PATCH_PATH', safePath.message);
      }
      if (safePath.path !== normalizePath(run.repairProposal.originalFilePath)) {
        throw await blocked('PATCH_CONTEXT_MISMATCH', 'GitHub PR creation is limited to the approved impacted file.');
      }
      const current = await this.api.getFile(repository.installationId, repository.owner, repository.name, safePath.path, base.sha);
      if (sha256(current.content) !== run.repairProposal.originalCodeHash) {
        throw await blocked('STALE_REPOSITORY', 'Repository file changed after validation.');
      }
      const applied = applyUnifiedDiff(current.content, file.diff);
      if (!applied.valid) {
        throw await blocked('PATCH_REPLAY_FAILED', applied.message);
      }
      files.push({ path: safePath.path, content: applied.proposedCode });
    }

    const branchName = await this.availableBranchName(repository.id, repository.installationId, repository.owner, repository.name, run);
    const branch = await this.prisma.gitHubRepairBranch.create({
      data: {
        repairRunId: run.id,
        repositoryId: repository.id,
        branchName,
        baseBranch,
        baseCommitSha: base.sha,
        status: GitHubRepairBranchStatus.CREATING
      }
    });
    await this.audit({
      type: GitHubOperationType.CREATE_BRANCH,
      status: GitHubOperationStatus.PENDING,
      userId: ownerId,
      projectId: run.projectId,
      connectionId: repository.connectionId,
      repositoryId: repository.id,
      repairRunId: run.id,
      message: 'Creating GitHub repair branch.',
      metadata: { branchName, baseBranch }
    });

    const createdBranch = await this.api.createBranch({
      installationId: repository.installationId,
      owner: repository.owner,
      repo: repository.name,
      branch: branchName,
      baseSha: base.sha
    });
    await this.prisma.gitHubRepairBranch.update({
      where: { id: branch.id },
      data: { status: GitHubRepairBranchStatus.CREATED, headCommitSha: createdBranch.sha }
    });

    const commitMessage = commitMessageFor(run);
    const commit = await this.api.createCommit({
      installationId: repository.installationId,
      owner: repository.owner,
      repo: repository.name,
      branch: branchName,
      baseSha: base.sha,
      message: commitMessage,
      files
    });
    const storedCommit = await this.prisma.gitHubRepairCommit.create({
      data: {
        repairRunId: run.id,
        branchId: branch.id,
        commitSha: commit.sha,
        message: commitMessage,
        filesChanged: files.length
      }
    });
    await this.prisma.gitHubRepairBranch.update({
      where: { id: branch.id },
      data: { status: GitHubRepairBranchStatus.PUSHED, headCommitSha: commit.sha }
    });
    await this.audit({
      type: GitHubOperationType.CREATE_COMMIT,
      status: GitHubOperationStatus.SUCCESS,
      userId: ownerId,
      projectId: run.projectId,
      connectionId: repository.connectionId,
      repositoryId: repository.id,
      repairRunId: run.id,
      message: 'Verified repair commit created.',
      metadata: { commitSha: storedCommit.commitSha, filesChanged: files.length }
    });

    const title = prTitleFor(run);
    const body = prBodyFor(run);
    const pr = await this.api.createDraftPullRequest({
      installationId: repository.installationId,
      owner: repository.owner,
      repo: repository.name,
      title,
      body,
      head: branchName,
      base: baseBranch
    });
    const storedPr = await this.prisma.gitHubPullRequest.create({
      data: {
        repairRunId: run.id,
        repositoryId: repository.id,
        branchId: branch.id,
        githubPrNumber: pr.number,
        title,
        body,
        url: pr.url,
        baseBranch,
        headBranch: branchName,
        state: pr.draft ? GitHubPullRequestStatus.DRAFT : GitHubPullRequestStatus.OPEN,
        draft: pr.draft,
        mergeable: pr.mergeable,
        mergeState: pr.mergeState
      },
      include: pullRequestInclude()
    });
    await this.audit({
      type: GitHubOperationType.CREATE_DRAFT_PR,
      status: GitHubOperationStatus.SUCCESS,
      userId: ownerId,
      projectId: run.projectId,
      connectionId: repository.connectionId,
      repositoryId: repository.id,
      repairRunId: run.id,
      message: 'Draft pull request created. ContractGuard will not merge it automatically.',
      metadata: { pullRequest: pr.number, url: pr.url }
    });
    await this.activity.record({
      userId: ownerId,
      projectId: run.projectId,
      action: 'PR_CREATED',
      resourceType: 'GitHubPullRequest',
      resourceId: storedPr.id,
      title: 'Draft PR created',
      message: `Draft PR #${pr.number} was created for ${repository.fullName}.`,
      result: ActivityResult.SUCCESS,
      metadata: { url: pr.url, repairRunId: run.id }
    });
    await this.activity.notify({
      userId: ownerId,
      projectId: run.projectId,
      type: NotificationType.PR_CREATED,
      title: 'Draft PR created',
      message: `ContractGuard created draft PR #${pr.number}.`,
      resourceType: 'GitHubPullRequest',
      resourceId: storedPr.id
    });

    await this.syncChecksForPullRequest(storedPr.id, repository, commit.sha);
    return this.findPullRequest(ownerId, storedPr.id);
  }

  async pullRequests(ownerId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    return this.prisma.gitHubPullRequest.findMany({
      where: { repairRun: { project: { ownerId } } },
      include: pullRequestInclude(),
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });
  }

  async findPullRequest(ownerId: string, id: string) {
    const pr = await this.prisma.gitHubPullRequest.findFirst({
      where: { id, repairRun: { project: { ownerId } } },
      include: pullRequestInclude()
    });
    if (!pr) {
      throw new NotFoundException({ code: 'GITHUB_PR_NOT_FOUND', message: 'GitHub pull request not found.' });
    }
    return pr;
  }

  async pullRequestStatus(ownerId: string, id: string) {
    const pr = await this.findPullRequest(ownerId, id);
    return {
      id: pr.id,
      url: pr.url,
      number: pr.githubPrNumber,
      state: pr.state,
      draft: pr.draft,
      mergeable: pr.mergeable,
      mergeState: pr.mergeState,
      checks: pr.checks,
      createdAt: pr.createdAt,
      updatedAt: pr.updatedAt,
      message: 'ContractGuard created this as a draft pull request and will not merge it automatically.'
    };
  }

  async webhook(headers: Record<string, string | string[] | undefined>, rawBody: Buffer, payload: unknown) {
    const deliveryId = header(headers, 'x-github-delivery');
    const eventName = header(headers, 'x-github-event');
    if (!deliveryId || !eventName) {
      throw new BadRequestException({ code: 'GITHUB_WEBHOOK_HEADERS_MISSING', message: 'Missing GitHub webhook headers.' });
    }
    this.verifyWebhookSignature(headers, rawBody);

    const body = asRecord(payload);
    const installationId = body.installation && typeof body.installation === 'object'
      ? String((body.installation as Record<string, unknown>).id ?? '')
      : null;
    const repositoryFullName = body.repository && typeof body.repository === 'object'
      ? String((body.repository as Record<string, unknown>).full_name ?? '')
      : null;
    const action = typeof body.action === 'string' ? body.action : null;

    const existing = await this.prisma.gitHubWebhookEvent.findUnique({ where: { deliveryId } });
    if (existing) {
      return existing;
    }

    const event = await this.prisma.gitHubWebhookEvent.create({
      data: {
        deliveryId,
        eventName,
        action,
        installationId,
        repositoryFullName,
        payload: jsonInput(body)
      }
    });

    try {
      const context = await this.webhookContext(body);
      await this.audit({
        type: GitHubOperationType.WEBHOOK_RECEIVED,
        status: GitHubOperationStatus.SUCCESS,
        userId: context?.connection.userId,
        connectionId: context?.connection.id,
        repositoryId: context?.repository?.id,
        message: `GitHub webhook ${eventName} received.`,
        metadata: { eventId: event.id, deliveryId, action }
      });
      await this.handleWebhook(event.id, eventName, body);
      return this.prisma.gitHubWebhookEvent.update({
        where: { id: event.id },
        data: { status: 'PROCESSED', processedAt: new Date() }
      });
    } catch (error) {
      return this.prisma.gitHubWebhookEvent.update({
        where: { id: event.id },
        data: { status: 'FAILED', processedAt: new Date(), errorMessage: errorMessage(error) }
      });
    }
  }

  private async handleWebhook(eventId: string, eventName: string, body: Record<string, unknown>) {
    if (eventName === 'installation') {
      await this.handleInstallationWebhook(eventId, body);
      return;
    }
    if (eventName === 'installation_repositories') {
      await this.handleInstallationRepositoriesWebhook(eventId, body);
      return;
    }
    if (eventName === 'push') {
      await this.handlePushWebhook(eventId, body);
      return;
    }
    if (eventName === 'pull_request') {
      await this.handlePullRequestWebhook(body);
      return;
    }
    if (eventName === 'check_run' || eventName === 'check_suite') {
      await this.handleCheckWebhook(body);
      return;
    }
    await this.prisma.gitHubOperation.create({
      data: {
        type: GitHubOperationType.WEBHOOK_PROCESSED,
        status: GitHubOperationStatus.SUCCESS,
        message: `GitHub webhook ${eventName} processed.`,
        metadata: { eventId }
      }
    });
  }

  private async handleInstallationWebhook(eventId: string, body: Record<string, unknown>) {
    const installationId = installationIdFromPayload(body);
    if (!installationId) {
      return;
    }
    const connections = await this.prisma.gitHubConnection.findMany({ where: { installationId } });
    const action = typeof body.action === 'string' ? body.action : null;

    if (action === 'deleted') {
      await this.prisma.$transaction([
        this.prisma.gitHubRepository.updateMany({
          where: { installationId },
          data: { status: GitHubRepositoryStatus.DISCONNECTED }
        }),
        this.prisma.gitHubConnection.updateMany({
          where: { installationId },
          data: { status: GitHubConnectionStatus.REVOKED }
        })
      ]);
      await Promise.all(connections.map((connection) => this.audit({
        type: GitHubOperationType.WEBHOOK_PROCESSED,
        status: GitHubOperationStatus.SUCCESS,
        userId: connection.userId,
        connectionId: connection.id,
        message: 'GitHub App installation was removed.',
        metadata: { eventId, action }
      })));
      return;
    }

    if (action === 'suspend') {
      await this.prisma.gitHubConnection.updateMany({
        where: { installationId },
        data: { status: GitHubConnectionStatus.ERROR }
      });
      return;
    }

    if (action === 'unsuspend') {
      await this.prisma.gitHubConnection.updateMany({
        where: { installationId },
        data: { status: GitHubConnectionStatus.ACTIVE }
      });
    }

    await this.syncInstallationConnections(installationId, eventId);
  }

  private async handleInstallationRepositoriesWebhook(eventId: string, body: Record<string, unknown>) {
    const installationId = installationIdFromPayload(body);
    if (!installationId) {
      return;
    }

    const removedRepositoryIds = repositoryIdsFromPayloadArray(body.repositories_removed);
    if (removedRepositoryIds.length > 0) {
      await this.prisma.gitHubRepository.updateMany({
        where: {
          installationId,
          githubRepositoryId: { in: removedRepositoryIds }
        },
        data: { status: GitHubRepositoryStatus.DISCONNECTED, lastSyncedAt: new Date() }
      });
    }

    await this.syncInstallationConnections(installationId, eventId);
  }

  private async handlePushWebhook(eventId: string, body: Record<string, unknown>) {
    const installationId = installationIdFromPayload(body);
    const fullName = repositoryFullNameFromPayload(body);
    const ref = typeof body.ref === 'string' ? body.ref : '';
    const branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : null;
    const before = typeof body.before === 'string' ? body.before : null;
    const after = typeof body.after === 'string' ? body.after : null;
    if (!fullName || !installationId) {
      return;
    }

    const repository = await this.prisma.gitHubRepository.findFirst({
      where: { installationId, fullName },
      include: { connection: true, configurations: true }
    });
    if (!repository || repository.connection.status !== GitHubConnectionStatus.ACTIVE) {
      return;
    }

    await this.prisma.gitHubRepository.update({
      where: { id: repository.id },
      data: { status: GitHubRepositoryStatus.SYNCED, lastSyncedAt: new Date() }
    });
    await this.audit({
      type: GitHubOperationType.WEBHOOK_PROCESSED,
      status: GitHubOperationStatus.SUCCESS,
      userId: repository.connection.userId,
      connectionId: repository.connectionId,
      repositoryId: repository.id,
      message: `GitHub push processed for ${repository.fullName}.`,
      metadata: { eventId, branch, before, after }
    });

    if (!this.autoAnalyzePushWebhooks() || !branch || !before || !after || isZeroSha(before) || isZeroSha(after)) {
      return;
    }

    await this.startPushAnalyses(repository, branch, before, after, eventId);
  }

  private async syncInstallationConnections(installationId: string, eventId: string) {
    const connections = await this.prisma.gitHubConnection.findMany({
      where: { installationId, status: GitHubConnectionStatus.ACTIVE }
    });
    for (const connection of connections) {
      try {
        await this.syncConnectionRepositories(connection.id, connection.userId);
        await this.audit({
          type: GitHubOperationType.WEBHOOK_PROCESSED,
          status: GitHubOperationStatus.SUCCESS,
          userId: connection.userId,
          connectionId: connection.id,
          message: 'GitHub App installation repositories synchronized from webhook.',
          metadata: { eventId, installationId }
        });
      } catch (error) {
        await this.audit({
          type: GitHubOperationType.WEBHOOK_PROCESSED,
          status: GitHubOperationStatus.FAILED,
          userId: connection.userId,
          connectionId: connection.id,
          message: errorMessage(error),
          metadata: { eventId, installationId }
        });
      }
    }
  }

  private async startPushAnalyses(
    repository: LoadedRepository,
    branch: string,
    before: string,
    after: string,
    eventId: string
  ) {
    const configurations = repository.configurations as Array<{
      projectId: string;
      role: RepositoryRole;
    }>;
    const providerProjectIds = [
      ...new Set(
        configurations
          .filter((config: { role: RepositoryRole }) => config.role === RepositoryRole.PROVIDER || config.role === RepositoryRole.BOTH)
          .map((config: { projectId: string }) => config.projectId)
      )
    ];

    for (const projectId of providerProjectIds) {
      const consumerConfigsResult = await this.prisma.repositoryConfiguration.findMany({
        where: {
          projectId,
          role: { in: [RepositoryRole.CONSUMER, RepositoryRole.BOTH] },
          githubRepository: {
            connection: { userId: repository.connection.userId, status: GitHubConnectionStatus.ACTIVE },
            status: { not: GitHubRepositoryStatus.DISCONNECTED }
          }
        },
        include: { githubRepository: true }
      });
      const consumerConfigs = consumerConfigsResult as Array<{
        githubRepositoryId: string;
        baseBranch: string | null;
        githubRepository: { defaultBranch: string };
      }>;
      const consumerRepositoryIds = [
        ...new Set(consumerConfigs.map((config) => config.githubRepositoryId))
      ];
      if (consumerRepositoryIds.length === 0) {
        continue;
      }
      try {
        await this.analysis.startFromWebhook(repository.connection.userId, {
          projectId,
          providerRepositoryId: repository.id,
          providerBranch: branch,
          providerBaseCommitSha: before,
          providerTargetCommitSha: after,
          consumerRepositoryIds,
          consumerBranches: Object.fromEntries(
            consumerConfigs.map((config) => [
              config.githubRepositoryId,
              config.baseBranch ?? config.githubRepository.defaultBranch
            ])
          ),
          deliveryId: eventId
        });
      } catch (error) {
        await this.audit({
          type: GitHubOperationType.ANALYSIS_FAILED,
          status: GitHubOperationStatus.FAILED,
          userId: repository.connection.userId,
          projectId,
          connectionId: repository.connectionId,
          repositoryId: repository.id,
          message: errorMessage(error),
          metadata: { eventId, branch, before, after }
        });
      }
    }
  }

  private async handlePullRequestWebhook(body: Record<string, unknown>) {
    const pullRequest = body.pull_request as Record<string, unknown> | undefined;
    const repository = body.repository as Record<string, unknown> | undefined;
    if (!pullRequest || !repository) {
      return;
    }
    const fullName = String(repository.full_name ?? '');
    const number = Number(pullRequest.number);
    const stored = await this.prisma.gitHubPullRequest.findFirst({
      where: { githubPrNumber: number, repository: { fullName } }
    });
    if (!stored) {
      return;
    }
    const merged = Boolean(pullRequest.merged);
    const state = merged
      ? GitHubPullRequestStatus.MERGED
      : pullRequest.state === 'closed'
        ? GitHubPullRequestStatus.CLOSED
        : Boolean(pullRequest.draft)
          ? GitHubPullRequestStatus.DRAFT
          : GitHubPullRequestStatus.OPEN;
    await this.prisma.gitHubPullRequest.update({
      where: { id: stored.id },
      data: {
        state,
        draft: Boolean(pullRequest.draft),
        mergeable: typeof pullRequest.mergeable === 'boolean' ? pullRequest.mergeable : stored.mergeable,
        mergeState: typeof pullRequest.mergeable_state === 'string' ? pullRequest.mergeable_state : stored.mergeState,
        closedAt: typeof pullRequest.closed_at === 'string' && pullRequest.closed_at ? new Date(pullRequest.closed_at) : stored.closedAt,
        mergedAt: typeof pullRequest.merged_at === 'string' && pullRequest.merged_at ? new Date(pullRequest.merged_at) : stored.mergedAt
      }
    });
  }

  private async handleCheckWebhook(body: Record<string, unknown>) {
    const check = (body.check_run ?? body.check_suite) as Record<string, unknown> | undefined;
    const repository = body.repository as Record<string, unknown> | undefined;
    if (!check || !repository) {
      return;
    }
    const fullName = String(repository.full_name ?? '');
    const headSha = String(check.head_sha ?? '');
    const branch = await this.prisma.gitHubRepairBranch.findFirst({
      where: { headCommitSha: headSha, repository: { fullName } },
      include: { pullRequests: true }
    });
    const pr = branch?.pullRequests[0];
    if (!pr) {
      return;
    }
    await this.upsertCheck(pr.id, pr.repairRunId, {
      name: checkName(check),
      status: normalizeCheckStatus(String(check.status ?? 'unknown')),
      conclusion: typeof check.conclusion === 'string' ? check.conclusion : null,
      url: typeof check.html_url === 'string' ? check.html_url : null,
      startedAt: typeof check.started_at === 'string' ? check.started_at : null,
      completedAt: typeof check.completed_at === 'string' ? check.completed_at : null
    });
  }

  private async syncChecksForPullRequest(prId: string, repository: LoadedRepository, ref: string) {
    const pr = await this.prisma.gitHubPullRequest.findUniqueOrThrow({ where: { id: prId } });
    const checks = await this.api.listChecks(repository.installationId, repository.owner, repository.name, ref);
    for (const check of checks) {
      await this.upsertCheck(pr.id, pr.repairRunId, check);
    }
  }

  private async upsertCheck(prId: string, repairRunId: string, check: GitHubCheckInfo) {
    await this.prisma.gitHubCheckStatus.upsert({
      where: { prId_checkName: { prId, checkName: check.name } },
      update: {
        status: toCheckStatus(check.status),
        conclusion: toCheckConclusion(check.conclusion),
        url: check.url,
        startedAt: check.startedAt ? new Date(check.startedAt) : null,
        completedAt: check.completedAt ? new Date(check.completedAt) : null
      },
      create: {
        prId,
        repairRunId,
        checkName: check.name,
        status: toCheckStatus(check.status),
        conclusion: toCheckConclusion(check.conclusion),
        url: check.url,
        startedAt: check.startedAt ? new Date(check.startedAt) : null,
        completedAt: check.completedAt ? new Date(check.completedAt) : null
      }
    });
  }

  private async repositoryForRepairRun(ownerId: string, run: LoadedRepairRun) {
    const repositoryId = run.consumer.githubRepositoryId ?? run.project.githubRepositoryId;
    if (repositoryId) {
      return this.requireRepository(ownerId, repositoryId);
    }
    const config = await this.prisma.repositoryConfiguration.findFirst({
      where: {
        projectId: run.projectId,
        role: { in: [RepositoryRole.CONSUMER, RepositoryRole.BOTH] },
        githubRepository: { connection: { userId: ownerId, status: GitHubConnectionStatus.ACTIVE } }
      },
      include: { githubRepository: { include: { connection: true } } },
      orderBy: { createdAt: 'desc' }
    });
    return config?.githubRepository ?? null;
  }

  private async baseBranchForRun(projectId: string, repositoryId: string, fallback: string) {
    const config = await this.prisma.repositoryConfiguration.findFirst({
      where: {
        projectId,
        githubRepositoryId: repositoryId,
        role: { in: [RepositoryRole.CONSUMER, RepositoryRole.BOTH] }
      },
      orderBy: { createdAt: 'desc' }
    });
    return config?.baseBranch ?? fallback;
  }

  private async availableBranchName(
    repositoryId: string,
    installationId: string,
    owner: string,
    repo: string,
    run: LoadedRepairRun
  ) {
    const base = safeBranch(`contractguard/repair/${run.repairProposalId.slice(0, 8)}`);
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const candidate = attempt === 0 ? base : `${base}-v${attempt + 1}`;
      const dbBranch = await this.prisma.gitHubRepairBranch.findUnique({
        where: { repositoryId_branchName: { repositoryId, branchName: candidate } },
        select: { id: true }
      });
      const remoteExists = await this.api.branchExists(installationId, owner, repo, candidate);
      if (!dbBranch && !remoteExists) {
        return candidate;
      }
    }
    throw new BadRequestException({
      code: 'GITHUB_BRANCH_COLLISION',
      message: 'A safe repair branch name could not be found without overwriting an existing branch.'
    });
  }

  private verifyWebhookSignature(headers: Record<string, string | string[] | undefined>, rawBody: Buffer) {
    const secret = this.githubWebhookSecret();
    if (!secret) {
      if (this.config.get<string>('GITHUB_MOCK') === '1') {
        return;
      }
      throw new BadRequestException({
        code: 'GITHUB_WEBHOOK_SECRET_NOT_CONFIGURED',
        message: 'GitHub webhook secret is not configured.'
      });
    }
    const signature = header(headers, 'x-hub-signature-256');
    if (!signature?.startsWith('sha256=')) {
      throw new BadRequestException({ code: 'GITHUB_WEBHOOK_SIGNATURE_MISSING', message: 'Missing GitHub webhook signature.' });
    }
    const expected = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
    const received = Buffer.from(signature);
    const valid = received.length === Buffer.byteLength(expected) && timingSafeEqual(received, Buffer.from(expected));
    if (!valid) {
      throw new BadRequestException({ code: 'GITHUB_WEBHOOK_SIGNATURE_INVALID', message: 'Invalid GitHub webhook signature.' });
    }
  }

  private webhookContext(body: Record<string, unknown>) {
    const installationId = installationIdFromPayload(body);
    const fullName = repositoryFullNameFromPayload(body);
    if (!installationId && !fullName) {
      return null;
    }
    return this.prisma.gitHubRepository.findFirst({
      where: {
        ...(installationId ? { installationId } : {}),
        ...(fullName ? { fullName } : {})
      },
      include: { connection: true }
    }).then(async (repository) => {
      if (repository) {
        return { connection: repository.connection, repository };
      }
      if (!installationId) {
        return null;
      }
      const connection = await this.prisma.gitHubConnection.findFirst({ where: { installationId } });
      return connection ? { connection, repository: null } : null;
    });
  }

  private createConnectState(ownerId: string) {
    const payload = base64url(JSON.stringify({
      userId: ownerId,
      nonce: randomBytes(16).toString('base64url'),
      exp: Date.now() + 10 * 60 * 1000
    }));
    return `${payload}.${hmac(payload, this.connectStateSecret())}`;
  }

  private verifyConnectState(state: string | undefined, ownerId: string) {
    if (!state) {
      throw new BadRequestException({
        code: 'GITHUB_STATE_MISSING',
        message: 'GitHub installation state is missing.'
      });
    }
    const [payload, signature] = state.split('.');
    if (!payload || !signature) {
      throw new BadRequestException({ code: 'GITHUB_STATE_INVALID', message: 'GitHub installation state is invalid.' });
    }
    const expected = hmac(payload, this.connectStateSecret());
    if (!constantTimeEqual(signature, expected)) {
      throw new BadRequestException({ code: 'GITHUB_STATE_INVALID', message: 'GitHub installation state is invalid.' });
    }
    let decoded: { userId?: string; exp?: number };
    try {
      decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        userId?: string;
        exp?: number;
      };
    } catch {
      throw new BadRequestException({ code: 'GITHUB_STATE_INVALID', message: 'GitHub installation state is invalid.' });
    }
    if (decoded.userId !== ownerId || !decoded.exp || decoded.exp < Date.now()) {
      throw new BadRequestException({ code: 'GITHUB_STATE_EXPIRED', message: 'GitHub installation state expired.' });
    }
  }

  private connectStateSecret() {
    return this.config.get<string>('GITHUB_STATE_SECRET')
      ?? this.config.get<string>('JWT_SECRET')
      ?? this.githubWebhookSecret()
      ?? 'dev-only-contractguard-github-state';
  }

  private githubWebhookSecret() {
    return this.config.get<string>('GITHUB_WEBHOOK_SECRET') ?? this.config.get<string>('GITHUB_APP_WEBHOOK_SECRET');
  }

  private autoAnalyzePushWebhooks() {
    return this.config.get<string>('GITHUB_WEBHOOK_AUTO_ANALYZE') !== '0';
  }

  private async requireConnection(ownerId: string) {
    const connection = await this.connection(ownerId);
    if (!connection) {
      throw new NotFoundException({ code: 'GITHUB_CONNECTION_NOT_FOUND', message: 'GitHub is not connected.' });
    }
    return connection;
  }

  private async requireRepository(ownerId: string, repositoryId: string) {
    const repository = await this.prisma.gitHubRepository.findFirst({
      where: {
        id: repositoryId,
        connection: { userId: ownerId, status: GitHubConnectionStatus.ACTIVE }
      },
      include: { connection: true }
    });
    if (!repository) {
      throw new NotFoundException({ code: 'GITHUB_REPOSITORY_NOT_FOUND', message: 'GitHub repository not found.' });
    }
    return repository;
  }

  private async blockPr(ownerId: string, repairRunId: string, repositoryId: string | null, code: string, message: string) {
    const run = await this.prisma.repairRun.findUnique({ where: { id: repairRunId }, select: { projectId: true } });
    await this.audit({
      type: GitHubOperationType.CREATE_DRAFT_PR,
      status: GitHubOperationStatus.BLOCKED,
      userId: ownerId,
      projectId: run?.projectId,
      repositoryId,
      repairRunId,
      message,
      metadata: { code }
    });
    return new BadRequestException({ code, message });
  }

  private audit(data: {
    type: GitHubOperationType;
    status: GitHubOperationStatus;
    message: string;
    userId?: string | null;
    projectId?: string | null;
    connectionId?: string | null;
    repositoryId?: string | null;
    repairRunId?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    return this.prisma.gitHubOperation.create({
      data: {
        type: data.type,
        status: data.status,
        message: data.message,
        userId: data.userId ?? null,
        projectId: data.projectId ?? null,
        connectionId: data.connectionId ?? null,
        repositoryId: data.repositoryId ?? null,
        repairRunId: data.repairRunId ?? null,
        metadata: jsonInput(data.metadata)
      }
    });
  }
}

function repairRunForGithubInclude() {
  return {
    project: { include: { githubRepository: true } },
    consumer: { include: { githubRepository: true } },
    patchApplication: true,
    repairVerification: true,
    validationResult: true,
    repairImpactResult: true,
    repairProposal: {
      include: {
        impact: {
          include: {
            consumer: true,
            contractChange: {
              include: {
                contract: { include: { provider: true } },
                oldVersion: true,
                newVersion: true
              }
            }
          }
        }
      }
    }
  };
}

function pullRequestInclude() {
  return {
    repository: true,
    branch: true,
    checks: { orderBy: { checkName: 'asc' as const } },
    repairRun: {
      include: {
        repairVerification: true,
        validationResult: true,
        repairProposal: {
          include: {
            impact: {
              include: {
                consumer: true,
                contractChange: { include: { newVersion: true } }
              }
            }
          }
        }
      }
    }
  };
}

type LoadedRepairRun = any;
type LoadedRepository = any;

function validatePatchPath(value: string): { valid: true; path: string } | { valid: false; message: string } {
  const normalized = normalizePath(value);
  if (!normalized || isAbsolute(normalized)) {
    return { valid: false, message: 'Patch path must be relative.' };
  }
  const systemNormalized = normalize(normalized);
  if (systemNormalized.startsWith('..') || systemNormalized.includes(`..${sep}`)) {
    return { valid: false, message: 'Patch path cannot use path traversal.' };
  }
  const segments = normalized.split('/');
  if (segments.some((segment) => deniedSegments.has(segment))) {
    return { valid: false, message: 'Patch path targets an excluded directory.' };
  }
  if (segments[0] === '.github' && segments[1] === 'workflows') {
    return { valid: false, message: 'ContractGuard does not modify GitHub Actions workflows in Phase 6.' };
  }
  const lowerName = basename(normalized).toLowerCase();
  if (
    lowerName === '.env' ||
    lowerName.startsWith('.env.') ||
    lowerName.endsWith('.pem') ||
    lowerName.endsWith('.key') ||
    lowerName.startsWith('credentials.') ||
    lowerName.startsWith('secrets.')
  ) {
    return { valid: false, message: 'Patch path targets a protected file.' };
  }
  if (!allowedPatchExtensions.has(extname(normalized).toLowerCase())) {
    return { valid: false, message: 'Patch path uses an unsupported file type.' };
  }
  return { valid: true, path: normalized };
}

function assertSafeRepositoryPath(value: string | undefined, field: string, options: { allowDirectory?: boolean } = {}) {
  if (!value) {
    return;
  }
  const normalized = normalizePath(value);
  if (!normalized || isAbsolute(normalized)) {
    throw new BadRequestException({
      code: 'UNSAFE_REPOSITORY_PATH',
      message: `${field} must be a relative repository path.`
    });
  }
  const systemNormalized = normalize(normalized);
  if (systemNormalized.startsWith('..') || systemNormalized.includes(`..${sep}`)) {
    throw new BadRequestException({
      code: 'UNSAFE_REPOSITORY_PATH',
      message: `${field} cannot use path traversal.`
    });
  }
  const segments = normalized.split('/');
  if (segments.some((segment) => deniedSegments.has(segment))) {
    throw new BadRequestException({
      code: 'UNSAFE_REPOSITORY_PATH',
      message: `${field} targets an excluded directory.`
    });
  }
  if (!options.allowDirectory && !['.yaml', '.yml', '.json'].includes(extname(normalized).toLowerCase())) {
    throw new BadRequestException({
      code: 'UNSAFE_REPOSITORY_PATH',
      message: `${field} must point to a JSON or YAML OpenAPI file.`
    });
  }
}

function normalizePath(value: string) {
  return normalize(value.replaceAll('\\', '/')).replaceAll('\\', '/');
}

function safeBranch(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/\/+/g, '/')
    .replace(/-+/g, '-')
    .slice(0, 120)
    .replace(/[/-]+$/g, '');
}

function commitMessageFor(run: LoadedRepairRun) {
  const property = run.repairProposal.impact.propertyPath ?? 'api contract';
  return [
    `fix(contractguard): repair ${property} field`,
    '',
    `ContractGuard-Repair: ${run.repairProposalId}`,
    `ContractGuard-Run: ${run.id}`
  ].join('\n');
}

function prTitleFor(run: LoadedRepairRun) {
  const property = run.repairProposal.impact.propertyPath ?? 'API contract';
  return `fix: repair ${property} API contract for ${run.consumer.name}`;
}

function prBodyFor(run: LoadedRepairRun) {
  const change = run.repairProposal.impact.contractChange;
  const validation = run.validationResult;
  return [
    '## ContractGuard AI Repair',
    '',
    'This draft pull request was generated from a developer-approved ContractGuard repair.',
    '',
    '### Breaking Change',
    change.summary,
    '',
    '### Affected Consumer',
    run.consumer.name,
    '',
    '### Affected File',
    `\`${run.repairProposal.originalFilePath}\``,
    '',
    '### Repair',
    run.repairProposal.summary,
    '',
    '### Validation',
    `* Patch application: ${run.patchApplication?.status ?? 'UNKNOWN'}`,
    `* Typecheck: ${validation?.typecheckStatus ?? 'UNKNOWN'}`,
    `* Tests: ${validation?.testStatus ?? 'UNKNOWN'}`,
    `* Build: ${validation?.buildStatus ?? 'UNKNOWN'}`,
    `* Contract validation: ${validation?.contractStatus ?? 'UNKNOWN'}`,
    `* Post-repair scan: ${run.repairImpactResult?.status ?? 'UNKNOWN'}`,
    '',
    '### ContractGuard Result',
    run.repairVerification?.status ?? 'NOT_VALIDATED',
    '',
    '### Review',
    'This pull request requires developer review. ContractGuard does not automatically merge pull requests.'
  ].join('\n');
}

function toCheckStatus(value: string): GitHubCheckRunStatus {
  if (value === 'queued') {
    return GitHubCheckRunStatus.QUEUED;
  }
  if (value === 'in_progress') {
    return GitHubCheckRunStatus.IN_PROGRESS;
  }
  if (value === 'completed') {
    return GitHubCheckRunStatus.COMPLETED;
  }
  return GitHubCheckRunStatus.UNKNOWN;
}

function normalizeCheckStatus(value: string) {
  if (value === 'queued' || value === 'in_progress' || value === 'completed') {
    return value;
  }
  return 'unknown';
}

function toCheckConclusion(value: string | null): GitHubCheckConclusion {
  const normalized = value?.toUpperCase().replace(/-/g, '_');
  if (normalized && normalized in GitHubCheckConclusion) {
    return GitHubCheckConclusion[normalized as keyof typeof GitHubCheckConclusion];
  }
  return GitHubCheckConclusion.UNKNOWN;
}

function header(headers: Record<string, string | string[] | undefined>, name: string) {
  const direct = headers[name] ?? headers[name.toLowerCase()] ?? headers[name.toUpperCase()];
  return Array.isArray(direct) ? direct[0] : direct;
}

function installationIdFromPayload(body: Record<string, unknown>) {
  const installation = asRecord(body.installation);
  const id = installation.id;
  return id === undefined || id === null || id === '' ? null : String(id);
}

function repositoryFullNameFromPayload(body: Record<string, unknown>) {
  const repository = asRecord(body.repository);
  const fullName = repository.full_name;
  return typeof fullName === 'string' && fullName ? fullName : null;
}

function repositoryIdsFromPayloadArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => asRecord(item).id)
    .filter((id) => id !== undefined && id !== null && id !== '')
    .map(String);
}

function isZeroSha(value: string) {
  return /^0+$/.test(value);
}

function base64url(value: string | Buffer) {
  return Buffer.from(value).toString('base64url');
}

function hmac(value: string, secret: string) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

function constantTimeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function checkName(check: Record<string, unknown>) {
  const app = asRecord(check.app);
  return String(check.name ?? app.name ?? 'GitHub check');
}

function jsonInput(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) {
    return undefined;
  }
  return value as Prisma.InputJsonValue;
}

function safeConnection<T extends {
  encryptedAccessToken?: string | null;
  accessTokenDigest?: string | null;
  tokenExpiresAt?: Date | null;
}>(connection: T) {
  const {
    encryptedAccessToken: _encryptedAccessToken,
    accessTokenDigest: _accessTokenDigest,
    ...publicConnection
  } = connection;
  return {
    ...publicConnection,
    tokenStored: Boolean(_encryptedAccessToken),
    tokenExpiresAt: connection.tokenExpiresAt ?? null
  };
}

function parseOptionalDate(value: string | undefined) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'GitHub operation failed.';
}

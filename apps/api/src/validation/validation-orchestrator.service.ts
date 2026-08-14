import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ActivityResult,
  NotificationType,
  PactValidationStatus,
  Prisma,
  RepairRunStatus,
  ValidationAuditAction,
  ValidationArtifactType,
  ValidationOverallStatus,
  ValidationRunStatus,
  ValidationStage
} from '@prisma/client';
import { createHash } from 'crypto';
import { ActivityService } from '../activity/activity.service';
import { PrismaService } from '../prisma/prisma.service';
import { ContractValidationService } from './contract-validation.service';
import { DockerService } from './docker.service';
import { PackageManagerService } from './package-manager.service';
import { PatchApplicationService } from './patch-application.service';
import { PactService } from './pact.service';
import { RepairVerificationService } from './repair-verification.service';
import { RepairWorkspaceService } from './repair-workspace.service';
import {
  DockerCommand,
  ProjectDetection,
  ValidationCommandKind,
  ValidationPolicy,
  ValidationWorkspace
} from './validation.types';

const finalRepairStatuses = [
  RepairRunStatus.COMPLETED,
  RepairRunStatus.FAILED,
  RepairRunStatus.TIMEOUT,
  RepairRunStatus.CANCELLED,
  RepairRunStatus.CLEANUP_FAILED
];

@Injectable()
export class ValidationOrchestratorService {
  private readonly logger = new Logger(ValidationOrchestratorService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly docker: DockerService,
    private readonly workspaceService: RepairWorkspaceService,
    private readonly packageManager: PackageManagerService,
    private readonly patchApplication: PatchApplicationService,
    private readonly contractValidation: ContractValidationService,
    private readonly pact: PactService,
    private readonly verification: RepairVerificationService,
    private readonly activity: ActivityService
  ) {}

  async execute(repairRunId: string, userId: string) {
    const startedAt = new Date();
    let workspace: ValidationWorkspace | null = null;
    let containerId: string | null = null;

    try {
      const run = await this.loadRun(repairRunId);
      if (isFinalRepairStatus(run.status)) {
        return;
      }

      const policy = this.policy();
      await this.updateRun(repairRunId, RepairRunStatus.PREPARING, { startedAt });
      await this.audit(repairRunId, userId, ValidationAuditAction.VALIDATION_STARTED);

      const sourceRoot = run.repairProposal.impact.scan?.rootPath ?? run.consumer.localPath;
      if (!sourceRoot) {
        throw new Error('Consumer source root is unavailable.');
      }

      const setupRun = await this.startStage(repairRunId, ValidationStage.SETUP, 'Create isolated workspace');
      workspace = await this.workspaceService.create(sourceRoot, repairRunId);
      await this.prisma.repairRun.update({
        where: { id: repairRunId },
        data: { workspacePath: workspace.rootPath }
      });
      await this.audit(repairRunId, userId, ValidationAuditAction.WORKSPACE_CREATED, { workspaceId: workspace.id });

      const dockerStatus = await this.docker.status();
      if (!dockerStatus.available) {
        await this.finishStage(setupRun.id, ValidationRunStatus.FAILED, {
          stderr: dockerStatus.reason ?? 'Docker is unavailable.',
          summary: dockerStatus.reason ?? 'Docker is unavailable.'
        });
        throw new Error(dockerStatus.reason ?? 'Docker is unavailable.');
      }
      const container = await this.docker.createContainer({
        repairRunId,
        repairPath: workspace.repairPath
      });
      containerId = container.id;
      await this.prisma.repairRun.update({
        where: { id: repairRunId },
        data: { containerId }
      });

      const project = await this.packageManager.detect(workspace.repairPath);
      await this.contractValidation.generateContractTest({
        workspace,
        proposal: run.repairProposal
      });
      await this.finishStage(setupRun.id, ValidationRunStatus.PASSED, {
        stdout: `Workspace ${workspace.id} prepared. Docker ${dockerStatus.mocked ? 'mock' : dockerStatus.version} ready.`,
        summary: 'Isolated repair workspace prepared.'
      });

      const install = await this.runCommandStage(repairRunId, containerId, project, 'INSTALL');
      if (this.shouldFailFast(policy, install.status)) {
        throw new Error('Dependency installation failed.');
      }

      if (policy.runBaseline) {
        await this.runBaseline(repairRunId, containerId, project, run.repairProposal, workspace, userId);
      }

      await this.updateRun(repairRunId, RepairRunStatus.PATCHING);
      const patchRun = await this.startStage(repairRunId, ValidationStage.PATCH, 'Apply approved unified diff');
      const patch = await this.patchApplication.apply({
        repairRunId,
        proposal: run.repairProposal,
        workspace
      });
      if (!patch.applied) {
        await this.audit(repairRunId, userId, ValidationAuditAction.PATCH_REJECTED, { message: patch.message });
        await this.finishStage(patchRun.id, ValidationRunStatus.FAILED, {
          stderr: patch.message,
          summary: patch.message
        });
        throw new Error(patch.message);
      }
      await this.audit(repairRunId, userId, ValidationAuditAction.PATCH_APPLIED, {
        filesChanged: patch.filesChanged,
        linesAdded: patch.linesAdded,
        linesRemoved: patch.linesRemoved
      });
      await this.prisma.repairRun.update({
        where: { id: repairRunId },
        data: {
          validatedPatchHash: sha256(run.repairProposal.diff),
          validatedContractVersionId: run.repairProposal.impact.contractChange.newVersionId
        }
      });
      await this.finishStage(patchRun.id, ValidationRunStatus.PASSED, {
        stdout: `Changed files: ${patch.changedFiles.join(', ')}`,
        summary: 'Patch applied to isolated workspace.'
      });

      const typecheck = await this.runCommandStage(repairRunId, containerId, project, 'TYPECHECK');
      const lint = await this.runCommandStage(repairRunId, containerId, project, 'LINT');
      const test = await this.runCommandStage(repairRunId, containerId, project, 'TEST');
      const build = this.shouldSkipAfterFailure(policy, typecheck.status)
        ? await this.skipStage(repairRunId, ValidationStage.BUILD, 'Build skipped after typecheck failure.')
        : await this.runCommandStage(repairRunId, containerId, project, 'BUILD');
      const contract = this.shouldSkipAfterFailure(policy, typecheck.status)
        ? await this.skipStage(repairRunId, ValidationStage.CONTRACT_TEST, 'Contract test skipped after typecheck failure.')
        : await this.runContractStage(repairRunId, containerId, project, workspace, run.repairProposal);
      const pact = await this.runPactStage(
        repairRunId,
        containerId,
        project,
        run.consumer.name,
        run.repairProposal.impact.contractChange.contract.provider.name
      );
      const postScan = await this.runPostScanStage(repairRunId, workspace, run.repairProposal);

      await this.updateRun(repairRunId, RepairRunStatus.VERIFYING);
      const verifyRun = await this.startStage(repairRunId, ValidationStage.VERIFY, 'Compute repair verification');
      const result = await this.verification.finalize({
        repairRunId,
        policy,
        impactId: run.repairProposal.impact.id,
        stages: {
          typecheck: typecheck.status,
          lint: lint.status,
          test: test.status,
          build: build.status,
          contract: contract.status,
          pact: pact.status,
          postScanResolved: postScan.resolved
        }
      });
      await this.finishStage(verifyRun.id, ValidationRunStatus.PASSED, {
        stdout: result.summary,
        summary: result.summary
      });

      const completedAt = new Date();
      await this.prisma.repairRun.update({
        where: { id: repairRunId },
        data: {
          status: result.overallStatus === ValidationOverallStatus.FAILED
            ? RepairRunStatus.FAILED
            : RepairRunStatus.COMPLETED,
          completedAt,
          durationMs: completedAt.getTime() - startedAt.getTime(),
          errorMessage: result.overallStatus === ValidationOverallStatus.FAILED ? result.summary : null
        }
      });
      await this.audit(repairRunId, userId, ValidationAuditAction.VALIDATION_COMPLETED, {
        status: result.status,
        score: result.score
      });
      await this.activity.record({
        userId,
        projectId: run.consumer.projectId,
        action: 'VALIDATION_COMPLETED',
        resourceType: 'RepairRun',
        resourceId: repairRunId,
        title: result.overallStatus === ValidationOverallStatus.FAILED ? 'Validation failed' : 'Validation completed',
        message: result.summary,
        result: result.overallStatus === ValidationOverallStatus.FAILED ? ActivityResult.FAILED : ActivityResult.SUCCESS,
        metadata: { score: result.score, status: result.status }
      });
      await this.activity.notify({
        userId,
        projectId: run.consumer.projectId,
        type: result.overallStatus === ValidationOverallStatus.FAILED
          ? NotificationType.VALIDATION_FAILED
          : NotificationType.VALIDATION_COMPLETED,
        title: result.overallStatus === ValidationOverallStatus.FAILED ? 'Validation failed' : 'Validation completed',
        message: result.summary,
        resourceType: 'RepairRun',
        resourceId: repairRunId
      });
    } catch (error) {
      const completedAt = new Date();
      const message = errorMessage(error);
      const status = message.toLowerCase().includes('timed out')
        ? RepairRunStatus.TIMEOUT
        : RepairRunStatus.FAILED;
      await this.prisma.repairRun.update({
        where: { id: repairRunId },
        data: {
          status,
          completedAt,
          durationMs: completedAt.getTime() - startedAt.getTime(),
          errorMessage: message
        }
      }).catch(() => undefined);
      await this.audit(repairRunId, userId, ValidationAuditAction.VALIDATION_FAILED, { message }).catch(() => undefined);
      const failedRun = await this.prisma.repairRun.findUnique({ where: { id: repairRunId }, select: { projectId: true } }).catch(() => null);
      await this.activity.record({
        userId,
        projectId: failedRun?.projectId ?? null,
        action: 'VALIDATION_FAILED',
        resourceType: 'RepairRun',
        resourceId: repairRunId,
        title: 'Validation failed',
        message,
        result: ActivityResult.FAILED
      }).catch(() => undefined);
      await this.activity.notify({
        userId,
        projectId: failedRun?.projectId ?? null,
        type: NotificationType.VALIDATION_FAILED,
        title: 'Validation failed',
        message,
        resourceType: 'RepairRun',
        resourceId: repairRunId
      }).catch(() => undefined);
      this.logger.warn(`repair validation failed run=${repairRunId}: ${message}`);
    } finally {
      await this.cleanup(repairRunId, userId, containerId, workspace);
    }
  }

  private async runCommandStage(
    repairRunId: string,
    containerId: string,
    project: ProjectDetection,
    kind: ValidationCommandKind
  ) {
    const timeoutMs = readInteger(this.config.get<string>('VALIDATION_TIMEOUT_MS'), 300000);
    const command = this.packageManager.commandFor(kind, project, timeoutMs);
    const stage = command?.stage ?? stageForKind(kind);
    if (!command) {
      return this.skipStage(repairRunId, stage, skipReason(kind));
    }

    const auditStart = auditStartForStage(stage);
    if (auditStart) {
      await this.audit(repairRunId, null, auditStart);
    }
    await this.updateRun(repairRunId, statusForStage(stage));
    const validationRun = await this.startStage(repairRunId, stage, command.display);
    const result = await this.docker.runCommand(containerId, command);
    await this.finishStage(validationRun.id, result.status, {
      command: command.display,
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      stdout: result.stdout,
      stderr: result.stderr,
      summary: result.summary
    });
    await this.createLogArtifact(repairRunId, validationRun.id, stage, result.stdout, result.stderr);
    const auditEnd = auditEndForStage(stage);
    if (auditEnd) {
      await this.audit(repairRunId, null, auditEnd, { status: result.status });
    }
    return result;
  }

  private async runContractStage(
    repairRunId: string,
    containerId: string,
    project: ProjectDetection,
    workspace: ValidationWorkspace,
    proposal: LoadedRepairRun['repairProposal']
  ) {
    const command = this.packageManager.commandFor('CONTRACT_TEST', project, readInteger(this.config.get<string>('VALIDATION_TIMEOUT_MS'), 300000));
    await this.updateRun(repairRunId, RepairRunStatus.CONTRACT_TESTING);
    await this.audit(repairRunId, null, ValidationAuditAction.CONTRACT_TEST_STARTED);
    const validationRun = await this.startStage(repairRunId, ValidationStage.CONTRACT_TEST, command?.display ?? 'Contract validation');
    const commandResult = command
      ? await this.docker.runCommand(containerId, command)
      : { status: ValidationRunStatus.PASSED, exitCode: 0, stdout: '', stderr: '', durationMs: 0, summary: 'Contract command skipped.' };
    const contractResult = await this.contractValidation.validateContract({ workspace, proposal });
    const status = commandResult.status === ValidationRunStatus.PASSED ? contractResult.status : commandResult.status;
    const summary = status === ValidationRunStatus.PASSED ? contractResult.summary : commandResult.summary;
    await this.finishStage(validationRun.id, status, {
      command: command?.display ?? 'Contract validation',
      exitCode: commandResult.exitCode,
      durationMs: commandResult.durationMs,
      stdout: [commandResult.stdout, JSON.stringify(contractResult.report, null, 2)].filter(Boolean).join('\n'),
      stderr: commandResult.stderr,
      summary
    });
    await this.prisma.validationArtifact.create({
      data: {
        repairRunId,
        validationRunId: validationRun.id,
        type: ValidationArtifactType.CONTRACT_REPORT,
        name: 'contract-validation.json',
        path: null,
        size: JSON.stringify(contractResult.report).length
      }
    });
    await this.audit(repairRunId, null, ValidationAuditAction.CONTRACT_TEST_COMPLETED, { status });
    return { status };
  }

  private async runPactStage(
    repairRunId: string,
    containerId: string,
    project: ProjectDetection,
    consumerName: string,
    providerName: string
  ) {
    if (!project.hasPact) {
      await this.pact.record({ repairRunId, consumerName, providerName, project });
      const skipped = await this.skipStage(repairRunId, ValidationStage.PACT_TEST, 'Pact is not configured for this consumer.');
      return skipped;
    }

    await this.audit(repairRunId, null, ValidationAuditAction.PACT_TEST_STARTED);
    const result = await this.runCommandStage(repairRunId, containerId, project, 'PACT_TEST');
    await this.pact.record({
      repairRunId,
      consumerName,
      providerName,
      project,
      status: result.status === ValidationRunStatus.PASSED ? PactValidationStatus.PASSED : PactValidationStatus.FAILED,
      result: { summary: result.summary }
    });
    await this.audit(repairRunId, null, ValidationAuditAction.PACT_TEST_COMPLETED, { status: result.status });
    return result;
  }

  private async runPostScanStage(
    repairRunId: string,
    workspace: ValidationWorkspace,
    proposal: LoadedRepairRun['repairProposal']
  ) {
    await this.updateRun(repairRunId, RepairRunStatus.SCANNING);
    await this.audit(repairRunId, null, ValidationAuditAction.POST_SCAN_STARTED);
    const validationRun = await this.startStage(repairRunId, ValidationStage.POST_SCAN, 'Post-repair static impact scan');
    const result = await this.contractValidation.postRepairScan({
      workspace,
      filePath: proposal.originalFilePath,
      propertyPath: proposal.impact.propertyPath
    });
    const status = result.resolved ? ValidationRunStatus.PASSED : ValidationRunStatus.FAILED;
    await this.finishStage(validationRun.id, status, {
      stdout: result.summary,
      summary: result.summary
    });
    await this.audit(repairRunId, null, ValidationAuditAction.POST_SCAN_COMPLETED, { status });
    return result;
  }

  private async runBaseline(
    repairRunId: string,
    containerId: string,
    project: ProjectDetection,
    proposal: LoadedRepairRun['repairProposal'],
    workspace: ValidationWorkspace,
    userId: string
  ) {
    await this.audit(repairRunId, userId, ValidationAuditAction.BASELINE_STARTED);
    const validationRun = await this.startStage(repairRunId, ValidationStage.BASELINE, 'Baseline validation before patch');
    const typecheck = await this.runDetachedCommand(containerId, project, 'TYPECHECK');
    const test = await this.runDetachedCommand(containerId, project, 'TEST');
    const build = await this.runDetachedCommand(containerId, project, 'BUILD');
    const contract = await this.contractValidation.postRepairScan({
      workspace,
      filePath: proposal.originalFilePath,
      propertyPath: proposal.impact.propertyPath
    });
    const contractStatus = contract.resolved ? ValidationRunStatus.PASSED : ValidationRunStatus.FAILED;
    const statuses = [typecheck.status, test.status, build.status, contractStatus];
    const status = statuses.some((item) => item === ValidationRunStatus.FAILED || item === ValidationRunStatus.TIMEOUT)
      ? ValidationRunStatus.FAILED
      : ValidationRunStatus.PASSED;
    await this.prisma.baselineValidation.upsert({
      where: { repairRunId },
      update: {
        status: status === ValidationRunStatus.PASSED ? ValidationOverallStatus.PASSED : ValidationOverallStatus.FAILED,
        typecheck: typecheck.status,
        test: test.status,
        build: build.status,
        contract: contractStatus
      },
      create: {
        repairRunId,
        status: status === ValidationRunStatus.PASSED ? ValidationOverallStatus.PASSED : ValidationOverallStatus.FAILED,
        typecheck: typecheck.status,
        test: test.status,
        build: build.status,
        contract: contractStatus
      }
    });
    await this.finishStage(validationRun.id, status, {
      stdout: [
        `Typecheck: ${typecheck.status}`,
        `Test: ${test.status}`,
        `Build: ${build.status}`,
        `Contract: ${contractStatus}`
      ].join('\n'),
      summary: 'Baseline validation completed inside the isolated container.'
    });
    await this.audit(repairRunId, userId, ValidationAuditAction.BASELINE_COMPLETED, { status });
  }

  private async runDetachedCommand(containerId: string, project: ProjectDetection, kind: ValidationCommandKind) {
    const command = this.packageManager.commandFor(kind, project, readInteger(this.config.get<string>('VALIDATION_TIMEOUT_MS'), 300000));
    if (!command) {
      return { status: ValidationRunStatus.SKIPPED };
    }
    return this.docker.runCommand(containerId, command);
  }

  private shouldFailFast(policy: ValidationPolicy, status: ValidationRunStatus) {
    return policy.failFast && (status === ValidationRunStatus.FAILED || status === ValidationRunStatus.TIMEOUT);
  }

  private shouldSkipAfterFailure(policy: ValidationPolicy, status: ValidationRunStatus) {
    return this.shouldFailFast(policy, status);
  }

  private async skipStage(repairRunId: string, stage: ValidationStage, summary: string) {
    const validationRun = await this.startStage(repairRunId, stage, summary);
    await this.finishStage(validationRun.id, ValidationRunStatus.SKIPPED, { summary });
    return {
      status: ValidationRunStatus.SKIPPED,
      exitCode: null,
      stdout: '',
      stderr: '',
      durationMs: 0,
      summary
    };
  }

  private async startStage(repairRunId: string, stage: ValidationStage, command: string) {
    return this.prisma.validationRun.create({
      data: {
        repairRunId,
        stage,
        status: ValidationRunStatus.RUNNING,
        command,
        startedAt: new Date()
      }
    });
  }

  private async finishStage(
    id: string,
    status: ValidationRunStatus,
    data: {
      command?: string;
      exitCode?: number | null;
      durationMs?: number;
      stdout?: string;
      stderr?: string;
      summary?: string;
    }
  ) {
    return this.prisma.validationRun.update({
      where: { id },
      data: {
        status,
        command: data.command,
        exitCode: data.exitCode,
        durationMs: data.durationMs,
        stdout: data.stdout,
        stderr: data.stderr,
        summary: data.summary,
        completedAt: new Date()
      }
    });
  }

  private async createLogArtifact(
    repairRunId: string,
    validationRunId: string,
    stage: ValidationStage,
    stdout: string,
    stderr: string
  ) {
    const size = Buffer.byteLength(stdout, 'utf8') + Buffer.byteLength(stderr, 'utf8');
    if (size <= 0) {
      return;
    }
    await this.prisma.validationArtifact.create({
      data: {
        repairRunId,
        validationRunId,
        type: ValidationArtifactType.LOG,
        name: `${stage.toLowerCase()}-log.txt`,
        path: null,
        size
      }
    });
  }

  private async updateRun(repairRunId: string, status: RepairRunStatus, extra: Record<string, unknown> = {}) {
    await this.prisma.repairRun.update({
      where: { id: repairRunId },
      data: {
        status,
        ...extra
      }
    });
  }

  private async cleanup(
    repairRunId: string,
    userId: string,
    containerId: string | null,
    workspace: ValidationWorkspace | null
  ) {
    const cleanupRun = await this.prisma.validationRun.create({
      data: {
        repairRunId,
        stage: ValidationStage.CLEANUP,
        status: ValidationRunStatus.RUNNING,
        command: 'Cleanup validation resources',
        startedAt: new Date()
      }
    }).catch(() => null);

    try {
      await this.docker.removeContainer(containerId);
      await this.workspaceService.cleanup(workspace);
      if (cleanupRun) {
        await this.finishStage(cleanupRun.id, ValidationRunStatus.PASSED, {
          summary: 'Temporary validation resources cleaned up.'
        });
      }
      await this.audit(repairRunId, userId, ValidationAuditAction.CLEANUP_COMPLETED);
    } catch (error) {
      if (cleanupRun) {
        await this.finishStage(cleanupRun.id, ValidationRunStatus.FAILED, {
          stderr: errorMessage(error),
          summary: 'Validation cleanup failed.'
        }).catch(() => undefined);
      }
      await this.prisma.repairRun.update({
        where: { id: repairRunId },
        data: {
          status: RepairRunStatus.CLEANUP_FAILED,
          errorMessage: errorMessage(error)
        }
      }).catch(() => undefined);
      await this.audit(repairRunId, userId, ValidationAuditAction.CLEANUP_FAILED, { message: errorMessage(error) }).catch(() => undefined);
    }
  }

  private policy(): ValidationPolicy {
    return {
      requireTypecheck: readBoolean(this.config.get<string>('VALIDATION_REQUIRE_TYPECHECK'), true),
      requireTests: readBoolean(this.config.get<string>('VALIDATION_REQUIRE_TESTS'), false),
      requireBuild: readBoolean(this.config.get<string>('VALIDATION_REQUIRE_BUILD'), true),
      requireContractTests: readBoolean(this.config.get<string>('VALIDATION_REQUIRE_CONTRACT_TESTS'), true),
      requirePact: readBoolean(this.config.get<string>('VALIDATION_REQUIRE_PACT'), false),
      runBaseline: readBoolean(this.config.get<string>('RUN_BASELINE_VALIDATION'), true),
      failFast: readBoolean(this.config.get<string>('VALIDATION_FAIL_FAST'), true)
    };
  }

  private async audit(
    repairRunId: string,
    userId: string | null,
    action: ValidationAuditAction,
    metadata?: Record<string, unknown>
  ) {
    const run = await this.prisma.repairRun.findUnique({
      where: { id: repairRunId },
      select: { projectId: true, consumerId: true, repairProposalId: true }
    });
    if (!run) {
      return;
    }
    await this.prisma.validationAuditLog.create({
      data: {
        repairRunId,
        userId,
        projectId: run.projectId,
        consumerId: run.consumerId,
        repairProposalId: run.repairProposalId,
        action,
        metadata: metadata as Prisma.InputJsonValue | undefined
      }
    });
  }

  private loadRun(repairRunId: string) {
    return this.prisma.repairRun.findUniqueOrThrow({
      where: { id: repairRunId },
      include: repairRunInclude()
    });
  }
}

type LoadedRepairRun = Awaited<ReturnType<ValidationOrchestratorService['loadRun']>>;

function repairRunInclude() {
  return {
    consumer: true,
    repairProposal: {
      include: {
        impact: {
          include: {
            consumer: true,
            scan: true,
            contractChange: {
              include: {
                contract: { include: { provider: true } },
                newVersion: true
              }
            }
          }
        }
      }
    }
  };
}

function isFinalRepairStatus(status: RepairRunStatus) {
  return finalRepairStatuses.some((item) => item === status);
}

function stageForKind(kind: ValidationCommandKind) {
  if (kind === 'TYPECHECK') {
    return ValidationStage.TYPECHECK;
  }
  if (kind === 'LINT') {
    return ValidationStage.LINT;
  }
  if (kind === 'TEST') {
    return ValidationStage.TEST;
  }
  if (kind === 'BUILD') {
    return ValidationStage.BUILD;
  }
  if (kind === 'CONTRACT_TEST') {
    return ValidationStage.CONTRACT_TEST;
  }
  if (kind === 'PACT_TEST') {
    return ValidationStage.PACT_TEST;
  }
  return ValidationStage.INSTALL;
}

function statusForStage(stage: ValidationStage) {
  if (stage === ValidationStage.TYPECHECK) {
    return RepairRunStatus.TYPECHECKING;
  }
  if (stage === ValidationStage.LINT) {
    return RepairRunStatus.LINTING;
  }
  if (stage === ValidationStage.TEST) {
    return RepairRunStatus.TESTING;
  }
  if (stage === ValidationStage.BUILD) {
    return RepairRunStatus.BUILDING;
  }
  if (stage === ValidationStage.CONTRACT_TEST) {
    return RepairRunStatus.CONTRACT_TESTING;
  }
  if (stage === ValidationStage.PACT_TEST) {
    return RepairRunStatus.PACT_TESTING;
  }
  return RepairRunStatus.INSTALLING;
}

function skipReason(kind: ValidationCommandKind) {
  if (kind === 'TEST') {
    return 'No test script detected.';
  }
  if (kind === 'BUILD') {
    return 'No build script detected.';
  }
  if (kind === 'LINT') {
    return 'No lint script detected.';
  }
  if (kind === 'TYPECHECK') {
    return 'No typecheck script or local TypeScript dependency detected.';
  }
  if (kind === 'PACT_TEST') {
    return 'No pact:test script detected.';
  }
  return `${kind} skipped.`;
}

function auditStartForStage(stage: ValidationStage) {
  if (stage === ValidationStage.TYPECHECK) {
    return ValidationAuditAction.TYPECHECK_STARTED;
  }
  if (stage === ValidationStage.LINT) {
    return ValidationAuditAction.LINT_STARTED;
  }
  if (stage === ValidationStage.TEST) {
    return ValidationAuditAction.TEST_STARTED;
  }
  if (stage === ValidationStage.BUILD) {
    return ValidationAuditAction.BUILD_STARTED;
  }
  return null;
}

function auditEndForStage(stage: ValidationStage) {
  if (stage === ValidationStage.TYPECHECK) {
    return ValidationAuditAction.TYPECHECK_COMPLETED;
  }
  if (stage === ValidationStage.LINT) {
    return ValidationAuditAction.LINT_COMPLETED;
  }
  if (stage === ValidationStage.TEST) {
    return ValidationAuditAction.TEST_COMPLETED;
  }
  if (stage === ValidationStage.BUILD) {
    return ValidationAuditAction.BUILD_COMPLETED;
  }
  return null;
}

function readBoolean(value: string | undefined, fallback: boolean) {
  if (value === undefined) {
    return fallback;
  }
  return value === '1' || value.toLowerCase() === 'true';
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function errorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Repair validation failed.';
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

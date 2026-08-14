import { Controller, Get, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { GitHubAnalysisStatus, GitHubPullRequestStatus, RepairRunStatus, RepairVerificationStatus } from '@prisma/client';
import { statfs } from 'fs/promises';
import { AiService } from './ai/ai.service';
import { CurrentUser } from './common/decorators/current-user.decorator';
import { AuthenticatedUser } from './auth/types/authenticated-user';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { GitHubService } from './github/github.service';
import { PrismaService } from './prisma/prisma.service';
import { DockerService } from './validation/docker.service';
import { ValidationQueueService } from './validation/validation-queue.service';

@Controller()
export class AppController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly docker: DockerService,
    private readonly ai: AiService,
    private readonly github: GitHubService,
    private readonly validationQueue: ValidationQueueService
  ) {}

  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'contractguard-api',
      timestamp: new Date().toISOString()
    };
  }

  @Get('health/ready')
  async ready() {
    const database = await this.databaseStatus();
    if (!database.ok) {
      throw new ServiceUnavailableException({
        code: 'SERVICE_NOT_READY',
        message: 'ContractGuard API is not ready.',
        details: { database }
      });
    }
    return {
      status: 'ready',
      service: 'contractguard-api',
      dependencies: {
        database,
        worker: { ok: true, queue: this.validationQueue.snapshot() }
      },
      timestamp: new Date().toISOString()
    };
  }

  @Get('health/system')
  @UseGuards(JwtAuthGuard)
  async system(@CurrentUser() user: AuthenticatedUser) {
    const [database, docker, ai, githubStatus, connection, storage] = await Promise.all([
      this.databaseStatus(),
      this.docker.status(),
      this.ai.status(),
      this.github.status(),
      this.github.connection(user.id),
      storageStatus()
    ]);
    return {
      status: database.ok ? 'ok' : 'degraded',
      components: {
        backend: { ok: true },
        database,
        worker: { ok: true, queue: this.validationQueue.snapshot() },
        docker: { ok: docker.available, mocked: docker.mocked, version: docker.version, reason: docker.reason },
        ollama: { ok: ai.available, model: ai.model, reason: ai.reason ?? null },
        github: { ok: githubStatus.configured, mocked: githubStatus.mocked, connected: Boolean(connection), reason: githubStatus.reason },
        storage
      },
      timestamp: new Date().toISOString()
    };
  }

  @Get('metrics')
  @UseGuards(JwtAuthGuard)
  async metrics(@CurrentUser() user: AuthenticatedUser) {
    const ownerId = user.id;
    const [
      totalAnalyses,
      successfulAnalyses,
      failedAnalyses,
      analysisDurations,
      totalAiRuns,
      aiDurations,
      validationRuns,
      validationDurations,
      breakingChanges,
      prs,
      createdPrs
    ] = await Promise.all([
      this.prisma.gitHubAnalysis.count({ where: { userId: ownerId } }),
      this.prisma.gitHubAnalysis.count({ where: { userId: ownerId, status: GitHubAnalysisStatus.COMPLETED } }),
      this.prisma.gitHubAnalysis.count({ where: { userId: ownerId, status: GitHubAnalysisStatus.FAILED } }),
      this.prisma.gitHubAnalysis.findMany({ where: { userId: ownerId, durationMs: { not: null } }, select: { durationMs: true } }),
      this.prisma.aiRun.count({ where: { project: { ownerId } } }),
      this.prisma.aiRun.findMany({ where: { project: { ownerId }, durationMs: { not: null } }, select: { durationMs: true } }),
      this.prisma.repairRun.count({ where: { project: { ownerId } } }),
      this.prisma.repairRun.findMany({ where: { project: { ownerId }, durationMs: { not: null } }, select: { durationMs: true } }),
      this.prisma.contractChange.count({ where: { breaking: true, contract: { provider: { project: { ownerId } } } } }),
      this.prisma.repairRun.count({ where: { project: { ownerId }, githubPullRequests: { some: {} } } }),
      this.prisma.gitHubPullRequest.count({
        where: { repairRun: { project: { ownerId } }, state: { in: [GitHubPullRequestStatus.DRAFT, GitHubPullRequestStatus.OPEN, GitHubPullRequestStatus.MERGED] } }
      })
    ]);
    const verifiedRepairs = await this.prisma.repairVerification.count({
      where: { status: RepairVerificationStatus.VERIFIED, repairRun: { project: { ownerId } } }
    });
    const completedValidationRuns = await this.prisma.repairRun.count({
      where: { project: { ownerId }, status: RepairRunStatus.COMPLETED }
    });

    return {
      analyses: {
        total: totalAnalyses,
        successful: successfulAnalyses,
        failed: failedAnalyses,
        successRate: percentage(successfulAnalyses, totalAnalyses),
        averageDurationMs: average(analysisDurations.map((item) => item.durationMs))
      },
      ai: {
        totalRuns: totalAiRuns,
        averageDurationMs: average(aiDurations.map((item) => item.durationMs))
      },
      validation: {
        totalRuns: validationRuns,
        completedRuns: completedValidationRuns,
        verifiedRepairs,
        successRate: percentage(verifiedRepairs, validationRuns),
        averageDurationMs: average(validationDurations.map((item) => item.durationMs))
      },
      contract: {
        breakingChanges
      },
      pullRequests: {
        repairRunsWithPr: prs,
        created: createdPrs,
        successRate: percentage(createdPrs, Math.max(validationRuns, createdPrs))
      },
      queue: this.validationQueue.snapshot(),
      timestamp: new Date().toISOString()
    };
  }

  private async databaseStatus() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        reason: error instanceof Error ? error.message : 'Database check failed.'
      };
    }
  }
}

async function storageStatus() {
  try {
    const stats = await statfs(process.cwd());
    const totalBytes = Number(stats.blocks) * Number(stats.bsize);
    const freeBytes = Number(stats.bavail) * Number(stats.bsize);
    const usedBytes = Math.max(totalBytes - freeBytes, 0);
    return {
      ok: totalBytes === 0 ? true : usedBytes / totalBytes < 0.9,
      totalBytes,
      freeBytes,
      usedBytes,
      usedPercent: totalBytes === 0 ? 0 : Math.round((usedBytes / totalBytes) * 100)
    };
  } catch {
    return { ok: false, reason: 'Storage usage is unavailable.' };
  }
}

function average(values: Array<number | null>) {
  const present = values.filter((value): value is number => typeof value === 'number');
  if (present.length === 0) {
    return null;
  }
  return Math.round(present.reduce((sum, value) => sum + value, 0) / present.length);
}

function percentage(part: number, total: number) {
  if (total <= 0) {
    return 0;
  }
  return Math.round((part / total) * 1000) / 10;
}

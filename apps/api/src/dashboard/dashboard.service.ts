import { Injectable } from '@nestjs/common';
import { GitHubPullRequestStatus, RepairProposalStatus, RepairVerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(ownerId: string) {
    const [
      projects,
      providerCount,
      consumerCount,
      contractCount,
      breakingChanges,
      pendingRepairs,
      validatedRepairs,
      draftPullRequests,
      activeAnalyses,
      unreadNotifications
    ] = await Promise.all([
      this.prisma.project.findMany({
        where: { ownerId },
        select: { id: true, name: true, description: true, createdAt: true, updatedAt: true }
      }),
      this.prisma.apiProvider.count({ where: { project: { ownerId } } }),
      this.prisma.consumer.count({ where: { project: { ownerId } } }),
      this.prisma.contract.count({ where: { provider: { project: { ownerId } } } }),
      this.prisma.contractChange.count({
        where: { breaking: true, contract: { provider: { project: { ownerId } } } }
      }),
      this.prisma.repairProposal.count({
        where: {
          status: RepairProposalStatus.PROPOSED,
          impact: { consumer: { project: { ownerId } } }
        }
      }),
      this.prisma.repairVerification.count({
        where: {
          status: RepairVerificationStatus.VERIFIED,
          repairRun: { project: { ownerId } }
        }
      }),
      this.prisma.gitHubPullRequest.count({
        where: {
          state: { in: [GitHubPullRequestStatus.DRAFT, GitHubPullRequestStatus.OPEN] },
          repairRun: { project: { ownerId } }
        }
      }),
      this.prisma.gitHubAnalysis.count({
        where: { userId: ownerId, status: { notIn: ['COMPLETED', 'FAILED'] } }
      }),
      this.prisma.notification.count({ where: { userId: ownerId, read: false } })
    ]);

    const projectHealth = await Promise.all(projects.map((project) => this.projectHealth(project.id)));
    return {
      projects: projects.length,
      apiProviders: providerCount,
      consumers: consumerCount,
      contracts: contractCount,
      breakingChanges,
      pendingRepairs,
      validatedRepairs,
      draftPullRequests,
      activeAnalyses,
      unreadNotifications,
      healthyProjects: projectHealth.filter((item) => item.status === 'HEALTHY').length,
      warningProjects: projectHealth.filter((item) => item.status === 'WARNING').length,
      criticalProjects: projectHealth.filter((item) => item.status === 'CRITICAL').length,
      unknownProjects: projectHealth.filter((item) => item.status === 'UNKNOWN').length
    };
  }

  recentAnalyses(ownerId: string) {
    return this.prisma.gitHubAnalysis.findMany({
      where: { userId: ownerId },
      include: {
        project: { select: { id: true, name: true } },
        providerRepository: true,
        steps: { orderBy: { createdAt: 'asc' } },
        repairProposals: { include: { repairRuns: { include: { githubPullRequests: true } } } }
      },
      orderBy: { createdAt: 'desc' },
      take: 8
    });
  }

  recentBreakingChanges(ownerId: string) {
    return this.prisma.contractChange.findMany({
      where: { breaking: true, contract: { provider: { project: { ownerId } } } },
      include: {
        contract: { include: { provider: true } },
        impacts: { include: { consumer: true } },
        findings: true
      },
      orderBy: { createdAt: 'desc' },
      take: 8
    });
  }

  recentRepairs(ownerId: string) {
    return this.prisma.repairProposal.findMany({
      where: { impact: { consumer: { project: { ownerId } } } },
      include: {
        impact: {
          include: {
            consumer: true,
            contractChange: { include: { contract: { include: { provider: true } } } }
          }
        },
        repairRuns: {
          include: {
            repairVerification: true,
            validationResult: true,
            githubPullRequests: true
          },
          orderBy: { createdAt: 'desc' },
          take: 1
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 8
    });
  }

  private async projectHealth(projectId: string) {
    const [analysisCount, openFindings, verifiedRepairs] = await Promise.all([
      this.prisma.gitHubAnalysis.count({ where: { projectId } }),
      this.prisma.finding.count({ where: { projectId, status: 'OPEN' } }),
      this.prisma.repairVerification.count({
        where: {
          status: RepairVerificationStatus.VERIFIED,
          repairRun: { projectId }
        }
      })
    ]);

    if (analysisCount === 0 && openFindings === 0) {
      return { status: 'UNKNOWN' as const, message: 'No recent analysis.' };
    }
    if (openFindings === 0) {
      return { status: 'HEALTHY' as const, message: 'No unresolved breaking changes.' };
    }
    if (verifiedRepairs > 0) {
      return { status: 'WARNING' as const, message: 'Breaking changes have repair coverage.' };
    }
    return { status: 'CRITICAL' as const, message: 'Breaking changes need validated repairs.' };
  }
}

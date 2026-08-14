import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityResult, RepairVerificationStatus } from '@prisma/client';
import { ActivityService } from '../activity/activity.service';
import { PaginationInput, parsePagination } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    private readonly activity: ActivityService
  ) {}

  async create(ownerId: string, dto: CreateProjectDto) {
    const project = await this.prisma.project.create({
      data: {
        name: dto.name,
        description: dto.description,
        ownerId
      },
      include: {
        _count: { select: { providers: true, consumers: true } }
      }
    });
    await this.activity.record({
      userId: ownerId,
      projectId: project.id,
      action: 'PROJECT_CREATED',
      resourceType: 'Project',
      resourceId: project.id,
      title: 'Project created',
      message: `${project.name} was created.`,
      result: ActivityResult.SUCCESS
    });
    return project;
  }

  async findAll(ownerId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    const projects = await this.prisma.project.findMany({
      where: { ownerId },
      include: {
        _count: { select: { providers: true, consumers: true, findings: true } }
      },
      orderBy: { updatedAt: 'desc' },
      take: page.take,
      skip: page.skip
    });

    return Promise.all(
      projects.map(async (project) => ({
        id: project.id,
        name: project.name,
        description: project.description,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        providerCount: project._count.providers,
        consumerCount: project._count.consumers,
        contractCount: await this.prisma.contract.count({
          where: { provider: { projectId: project.id } }
        }),
        openFindingCount: await this.prisma.finding.count({
          where: { projectId: project.id, status: 'OPEN' }
        }),
        affectedConsumerCount: await this.affectedConsumerCount(project.id),
        affectedFileCount: await this.affectedFileCount(project.id),
        health: await this.health(project.id)
      }))
    );
  }

  async findOne(ownerId: string, id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, ownerId },
      include: {
        providers: { orderBy: { createdAt: 'desc' } },
        consumers: { orderBy: { createdAt: 'desc' } }
      }
    });

    if (!project) {
      throw this.notFound();
    }

    const [
      contractCount,
      breakingChangeCount,
      openFindingCount,
      affectedConsumerCount,
      affectedFileCount,
      recentContractChanges,
      recentFindings,
      latestAnalysis,
      pendingRepairCount,
      validatedRepairCount,
      draftPullRequestCount,
      activity
    ] =
      await Promise.all([
        this.prisma.contract.count({ where: { provider: { projectId: project.id } } }),
        this.prisma.contractChange.count({
          where: { contract: { provider: { projectId: project.id } }, breaking: true }
        }),
        this.prisma.finding.count({ where: { projectId: project.id, status: 'OPEN' } }),
        this.affectedConsumerCount(project.id),
        this.affectedFileCount(project.id),
        this.prisma.contractChange.findMany({
          where: { contract: { provider: { projectId: project.id } } },
          include: {
            contract: { include: { provider: true } },
            oldVersion: { select: { id: true, versionLabel: true } },
            newVersion: { select: { id: true, versionLabel: true } }
          },
          orderBy: [{ breaking: 'desc' }, { createdAt: 'desc' }],
          take: 5
        }),
        this.prisma.finding.findMany({
          where: { projectId: project.id },
          include: {
            contractChange: {
              include: {
                contract: { include: { provider: true } },
                oldVersion: { select: { id: true, versionLabel: true } },
                newVersion: { select: { id: true, versionLabel: true } }
              }
            }
          },
          orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
          take: 5
        }),
        this.prisma.gitHubAnalysis.findFirst({
          where: { projectId: project.id },
          include: { providerRepository: true, steps: { orderBy: { createdAt: 'asc' } } },
          orderBy: { createdAt: 'desc' }
        }),
        this.prisma.repairProposal.count({
          where: {
            status: 'PROPOSED',
            impact: { consumer: { projectId: project.id } }
          }
        }),
        this.prisma.repairVerification.count({
          where: {
            status: RepairVerificationStatus.VERIFIED,
            repairRun: { projectId: project.id }
          }
        }),
        this.prisma.gitHubPullRequest.count({
          where: {
            repairRun: { projectId: project.id },
            state: { in: ['DRAFT', 'OPEN'] }
          }
        }),
        this.prisma.activityLog.findMany({
          where: { projectId: project.id },
          orderBy: { createdAt: 'desc' },
          take: 8
        })
      ]);

    return {
      ...project,
      contractCount,
      breakingChangeCount,
      openFindingCount,
      affectedConsumerCount,
      affectedFileCount,
      recentContractChanges,
      recentFindings,
      latestAnalysis,
      pendingRepairCount,
      validatedRepairCount,
      draftPullRequestCount,
      activity,
      health: await this.health(project.id)
    };
  }

  async assertOwner(ownerId: string, id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, ownerId },
      select: { id: true }
    });

    if (!project) {
      throw this.notFound();
    }

    return project;
  }

  async update(ownerId: string, id: string, dto: UpdateProjectDto) {
    await this.assertOwner(ownerId, id);
    const project = await this.prisma.project.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description
      }
    });
    await this.activity.record({
      userId: ownerId,
      projectId: project.id,
      action: 'PROJECT_UPDATED',
      resourceType: 'Project',
      resourceId: project.id,
      title: 'Project updated',
      message: `${project.name} settings were updated.`,
      result: ActivityResult.SUCCESS
    });
    return project;
  }

  async remove(ownerId: string, id: string) {
    const project = await this.prisma.project.findFirst({ where: { id, ownerId }, select: { id: true, name: true } });
    if (!project) {
      throw this.notFound();
    }
    await this.activity.record({
      userId: ownerId,
      projectId: project.id,
      action: 'PROJECT_DELETED',
      resourceType: 'Project',
      resourceId: project.id,
      title: 'Project deleted',
      message: `${project.name} was deleted.`,
      result: ActivityResult.WARNING
    });
    await this.prisma.project.delete({ where: { id } });
    return { success: true };
  }

  private notFound() {
    return new NotFoundException({
      code: 'NOT_FOUND',
      message: 'Project not found'
    });
  }

  private async affectedConsumerCount(projectId: string) {
    const consumers = await this.prisma.consumerImpact.findMany({
      where: { consumer: { projectId }, status: 'OPEN' },
      distinct: ['consumerId'],
      select: { consumerId: true }
    });
    return consumers.length;
  }

  private async affectedFileCount(projectId: string) {
    const files = await this.prisma.consumerImpact.findMany({
      where: { consumer: { projectId }, status: 'OPEN' },
      distinct: ['consumerId', 'filePath'],
      select: { consumerId: true, filePath: true }
    });
    return files.length;
  }

  private async health(projectId: string) {
    const [analysisCount, openFindingCount, validatedRepairCount] = await Promise.all([
      this.prisma.gitHubAnalysis.count({ where: { projectId } }),
      this.prisma.finding.count({ where: { projectId, status: 'OPEN' } }),
      this.prisma.repairVerification.count({
        where: {
          status: RepairVerificationStatus.VERIFIED,
          repairRun: { projectId }
        }
      })
    ]);

    if (analysisCount === 0 && openFindingCount === 0) {
      return { status: 'UNKNOWN', message: 'No recent analysis.' };
    }
    if (openFindingCount === 0) {
      return { status: 'HEALTHY', message: 'No unresolved breaking changes.' };
    }
    if (validatedRepairCount > 0) {
      return { status: 'WARNING', message: `${openFindingCount} open finding${openFindingCount === 1 ? '' : 's'} with repair coverage.` };
    }
    return { status: 'CRITICAL', message: `${openFindingCount} unresolved breaking change${openFindingCount === 1 ? '' : 's'}.` };
  }
}

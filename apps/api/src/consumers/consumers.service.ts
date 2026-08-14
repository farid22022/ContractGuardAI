import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { CreateConsumerDto } from './dto/create-consumer.dto';
import { UpdateConsumerDto } from './dto/update-consumer.dto';

@Injectable()
export class ConsumersService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(ProjectsService)
    private readonly projectsService: ProjectsService
  ) {}

  async create(ownerId: string, projectId: string, dto: CreateConsumerDto) {
    await this.projectsService.assertOwner(ownerId, projectId);
    return this.prisma.consumer.create({
      data: {
        name: dto.name,
        description: dto.description,
        type: dto.type,
        repositoryUrl: dto.repositoryUrl,
        localPath: dto.localPath,
        language: dto.language,
        framework: dto.framework,
        packageManager: dto.packageManager,
        projectId
      }
    });
  }

  async findAll(ownerId: string, projectId: string) {
    await this.projectsService.assertOwner(ownerId, projectId);
    const consumers = await this.prisma.consumer.findMany({
      where: { projectId },
      include: consumerInclude(),
      orderBy: { createdAt: 'desc' }
    });

    return consumers.map((consumer) => ({
      ...consumer,
      lastScan: consumer.scans[0] ?? null,
      scanCount: consumer._count.scans,
      apiUsageCount: consumer._count.apiUsages,
      impactCount: consumer._count.impacts
    }));
  }

  async findOne(ownerId: string, id: string) {
    const consumer = await this.prisma.consumer.findFirst({
      where: {
        id,
        project: { ownerId }
      },
      include: consumerInclude()
    });

    if (!consumer) {
      throw this.notFound();
    }

    return {
      ...consumer,
      lastScan: consumer.scans[0] ?? null,
      scanCount: consumer._count.scans,
      apiUsageCount: consumer._count.apiUsages,
      impactCount: consumer._count.impacts
    };
  }

  async update(ownerId: string, id: string, dto: UpdateConsumerDto) {
    const consumer = await this.findOne(ownerId, id);
    return this.prisma.consumer.update({
      where: { id: consumer.id },
      data: {
        name: dto.name,
        description: dto.description,
        type: dto.type,
        repositoryUrl: dto.repositoryUrl,
        localPath: dto.localPath,
        language: dto.language,
        framework: dto.framework,
        packageManager: dto.packageManager
      }
    });
  }

  async remove(ownerId: string, id: string) {
    const consumer = await this.findOne(ownerId, id);
    await this.prisma.consumer.delete({ where: { id: consumer.id } });
    return { success: true };
  }

  private notFound() {
    return new NotFoundException({
      code: 'NOT_FOUND',
      message: 'Consumer application not found'
    });
  }
}

function consumerInclude() {
  return {
    scans: {
      orderBy: { createdAt: 'desc' as const },
      take: 1
    },
    _count: {
      select: {
        scans: true,
        apiUsages: true,
        impacts: true
      }
    }
  };
}

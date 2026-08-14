import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { CreateProviderDto } from './dto/create-provider.dto';
import { UpdateProviderDto } from './dto/update-provider.dto';

@Injectable()
export class ProvidersService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(ProjectsService)
    private readonly projectsService: ProjectsService
  ) {}

  async create(ownerId: string, projectId: string, dto: CreateProviderDto) {
    await this.projectsService.assertOwner(ownerId, projectId);
    return this.prisma.apiProvider.create({
      data: {
        name: dto.name,
        description: dto.description,
        baseUrl: dto.baseUrl,
        projectId
      }
    });
  }

  async findAll(ownerId: string, projectId: string) {
    await this.projectsService.assertOwner(ownerId, projectId);
    return this.prisma.apiProvider.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' }
    });
  }

  async findOne(ownerId: string, id: string) {
    const provider = await this.prisma.apiProvider.findFirst({
      where: {
        id,
        project: { ownerId }
      }
    });

    if (!provider) {
      throw this.notFound();
    }

    return provider;
  }

  async update(ownerId: string, id: string, dto: UpdateProviderDto) {
    const provider = await this.findOne(ownerId, id);
    return this.prisma.apiProvider.update({
      where: { id: provider.id },
      data: {
        name: dto.name,
        description: dto.description,
        baseUrl: dto.baseUrl
      }
    });
  }

  async remove(ownerId: string, id: string) {
    const provider = await this.findOne(ownerId, id);
    await this.prisma.apiProvider.delete({ where: { id: provider.id } });
    return { success: true };
  }

  private notFound() {
    return new NotFoundException({
      code: 'NOT_FOUND',
      message: 'API provider not found'
    });
  }
}

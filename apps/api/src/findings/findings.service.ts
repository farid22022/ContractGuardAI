import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { FindingStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateFindingStatusDto } from './dto/update-finding-status.dto';

@Injectable()
export class FindingsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findAll(
    ownerId: string,
    filters: { status?: string; severity?: string; projectId?: string }
  ) {
    return this.prisma.finding.findMany({
      where: {
        project: { ownerId },
        ...(filters.status ? { status: filters.status as FindingStatus } : {}),
        ...(filters.severity ? { severity: filters.severity as never } : {}),
        ...(filters.projectId ? { projectId: filters.projectId } : {})
      },
      include: findingInclude(),
      orderBy: [{ status: 'asc' }, { severity: 'asc' }, { createdAt: 'desc' }]
    });
  }

  async findOne(ownerId: string, id: string) {
    const finding = await this.prisma.finding.findFirst({
      where: {
        id,
        project: { ownerId }
      },
      include: findingInclude()
    });

    if (!finding) {
      throw this.notFound();
    }

    return finding;
  }

  async updateStatus(ownerId: string, id: string, dto: UpdateFindingStatusDto) {
    const finding = await this.findOne(ownerId, id);
    return this.prisma.finding.update({
      where: { id: finding.id },
      data: { status: dto.status },
      include: findingInclude()
    });
  }

  private notFound() {
    return new NotFoundException({
      code: 'FINDING_NOT_FOUND',
      message: 'Finding not found'
    });
  }
}

function findingInclude() {
  return {
    project: { select: { id: true, name: true } },
    contractChange: {
      include: {
        contract: {
          include: {
            provider: {
              include: {
                project: { select: { id: true, name: true } }
              }
            }
          }
        },
        oldVersion: { select: { id: true, versionLabel: true } },
        newVersion: { select: { id: true, versionLabel: true } }
      }
    }
  };
}

import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  ContractChangeResult,
  ContractComparator
} from './analysis/contract-comparator';
import { CompareContractDto } from './dto/compare-contract.dto';
import { CreateContractVersionDto } from './dto/create-contract-version.dto';
import { CreateContractDto } from './dto/create-contract.dto';
import { UpdateContractDto } from './dto/update-contract.dto';
import { ValidateSpecificationDto } from './dto/validate-specification.dto';
import { OpenApiParserService } from './openapi/openapi-parser.service';

@Injectable()
export class ContractsService {
  private readonly comparator = new ContractComparator();

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(OpenApiParserService)
    private readonly parser: OpenApiParserService
  ) {}

  validate(dto: ValidateSpecificationDto) {
    assertSpecificationSize(dto.specification);
    return this.parser.validate(dto.specification, dto.fileName);
  }

  async create(ownerId: string, projectId: string, dto: CreateContractDto) {
    await this.assertProviderOwner(ownerId, projectId, dto.providerId);
    if (dto.specification) {
      assertSpecificationSize(dto.specification);
    }
    const parsed = dto.specification
      ? this.parser.parse(dto.specification, dto.fileName)
      : null;

    return this.prisma.$transaction(async (tx) => {
      const contract = await tx.contract.create({
        data: {
          name: dto.name,
          description: dto.description,
          providerId: dto.providerId
        }
      });

      if (parsed) {
        await tx.contractVersion.create({
          data: {
            contractId: contract.id,
            versionLabel: dto.versionLabel?.trim() || 'v1',
            specification: dto.specification ?? '',
            normalizedSpecification: parsed.normalizedJson,
            specificationFormat: parsed.format,
            openapiVersion: parsed.openapiVersion,
            contentHash: parsed.contentHash,
            source: 'UPLOAD'
          }
        });
      }

      return tx.contract.findUnique({
        where: { id: contract.id },
        include: contractInclude()
      });
    });
  }

  async findAll(ownerId: string, projectId: string) {
    await this.assertProjectOwner(ownerId, projectId);
    const contracts = await this.prisma.contract.findMany({
      where: {
        provider: {
          projectId,
          project: { ownerId }
        }
      },
      include: {
        provider: true,
        versions: { orderBy: { createdAt: 'desc' }, take: 1 },
        _count: { select: { versions: true } }
      },
      orderBy: { updatedAt: 'desc' }
    });

    return Promise.all(
      contracts.map(async (contract) => ({
        ...contract,
        currentVersion: contract.versions[0] ?? null,
        versionCount: contract._count.versions,
        breakingChangeCount: await this.prisma.contractChange.count({
          where: { contractId: contract.id, breaking: true }
        })
      }))
    );
  }

  async findOne(ownerId: string, id: string) {
    const contract = await this.prisma.contract.findFirst({
      where: {
        id,
        provider: { project: { ownerId } }
      },
      include: contractInclude()
    });

    if (!contract) {
      throw this.contractNotFound();
    }

    return {
      ...contract,
      currentVersion: contract.versions[0] ?? null,
      versionCount: contract._count.versions,
      breakingChangeCount: await this.prisma.contractChange.count({
        where: { contractId: contract.id, breaking: true }
      })
    };
  }

  async update(ownerId: string, id: string, dto: UpdateContractDto) {
    const contract = await this.assertContractOwner(ownerId, id);
    return this.prisma.contract.update({
      where: { id: contract.id },
      data: {
        name: dto.name,
        description: dto.description
      }
    });
  }

  async remove(ownerId: string, id: string) {
    const contract = await this.assertContractOwner(ownerId, id);
    await this.prisma.contract.delete({ where: { id: contract.id } });
    return { success: true };
  }

  async createVersion(ownerId: string, contractId: string, dto: CreateContractVersionDto) {
    const contract = await this.assertContractOwner(ownerId, contractId);
    assertSpecificationSize(dto.specification);
    const parsed = this.parser.parse(dto.specification, dto.fileName);
    const duplicate = await this.prisma.contractVersion.findFirst({
      where: { contractId, contentHash: parsed.contentHash },
      select: { id: true, versionLabel: true }
    });

    if (duplicate && !dto.allowDuplicate) {
      throw new ConflictException({
        code: 'DUPLICATE_CONTRACT_VERSION',
        message: `This specification is identical to contract version ${duplicate.versionLabel}.`,
        details: { duplicateVersionId: duplicate.id, duplicateVersionLabel: duplicate.versionLabel }
      });
    }

    const label = dto.versionLabel?.trim() || await this.nextVersionLabel(contractId);

    return this.prisma.contractVersion.create({
      data: {
        contractId: contract.id,
        versionLabel: label,
        specification: dto.specification,
        normalizedSpecification: parsed.normalizedJson,
        specificationFormat: parsed.format,
        openapiVersion: parsed.openapiVersion,
        contentHash: parsed.contentHash,
        source: 'UPLOAD'
      }
    });
  }

  async findVersions(ownerId: string, contractId: string) {
    await this.assertContractOwner(ownerId, contractId);
    return this.prisma.contractVersion.findMany({
      where: { contractId },
      orderBy: { createdAt: 'desc' }
    });
  }

  async findVersion(ownerId: string, contractId: string, versionId: string) {
    await this.assertContractOwner(ownerId, contractId);
    const version = await this.prisma.contractVersion.findFirst({
      where: { id: versionId, contractId }
    });

    if (!version) {
      throw this.versionNotFound();
    }

    return version;
  }

  async removeVersion(ownerId: string, contractId: string, versionId: string) {
    await this.findVersion(ownerId, contractId, versionId);
    const references = await this.prisma.contractChange.count({
      where: {
        contractId,
        OR: [{ oldVersionId: versionId }, { newVersionId: versionId }]
      }
    });

    if (references > 0) {
      throw new ConflictException({
        code: 'CONTRACT_VERSION_IN_USE',
        message: 'This contract version is referenced by a persisted comparison and cannot be deleted.'
      });
    }

    await this.prisma.contractVersion.delete({ where: { id: versionId } });
    return { success: true };
  }

  async compare(ownerId: string, contractId: string, dto: CompareContractDto) {
    const contract = await this.assertContractOwner(ownerId, contractId);
    if (dto.oldVersionId === dto.newVersionId) {
      throw new BadRequestException({
        code: 'SAME_VERSION_COMPARISON',
        message: 'Select two different contract versions to compare.'
      });
    }

    const [oldVersion, newVersion] = await Promise.all([
      this.findVersion(ownerId, contractId, dto.oldVersionId),
      this.findVersion(ownerId, contractId, dto.newVersionId)
    ]);
    const comparisonId = comparisonHash(contractId, oldVersion.id, newVersion.id);
    const existing = await this.prisma.contractChange.findMany({
      where: { contractId, oldVersionId: oldVersion.id, newVersionId: newVersion.id },
      orderBy: [{ breaking: 'desc' }, { severity: 'asc' }, { createdAt: 'asc' }]
    });

    if (existing.length > 0) {
      return this.formatComparison(comparisonId, oldVersion.versionLabel, newVersion.versionLabel, existing);
    }

    const result = this.comparator.compare(
      JSON.parse(oldVersion.normalizedSpecification),
      JSON.parse(newVersion.normalizedSpecification)
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const records = [];
      for (const change of result.changes) {
        const record = await tx.contractChange.create({
          data: {
            contractId,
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
            location: toJson(change.location),
            oldValue: toNullableJson(change.oldValue),
            newValue: toNullableJson(change.newValue),
            summary: change.summary,
            description: change.description
          }
        });

        if (change.breaking) {
          await tx.finding.create({
            data: {
              projectId: contract.provider.projectId,
              contractChangeId: record.id,
              title: findingTitle(change),
              description: change.description,
              severity: change.severity,
              status: 'OPEN'
            }
          });
        }

        records.push(record);
      }
      return records;
    });

    return this.formatComparison(comparisonId, oldVersion.versionLabel, newVersion.versionLabel, created);
  }

  async findChanges(
    ownerId: string,
    contractId: string,
    filters: { breaking?: string; severity?: string; sort?: string }
  ) {
    await this.assertContractOwner(ownerId, contractId);
    return this.prisma.contractChange.findMany({
      where: {
        contractId,
        ...(typeof filters.breaking === 'string'
          ? { breaking: filters.breaking === 'true' }
          : {}),
        ...(filters.severity ? { severity: filters.severity as never } : {})
      },
      include: {
        oldVersion: { select: { id: true, versionLabel: true } },
        newVersion: { select: { id: true, versionLabel: true } },
        findings: true,
        _count: { select: { impacts: true } }
      },
      orderBy: orderChanges(filters.sort)
    });
  }

  private formatComparison(
    comparisonId: string,
    oldVersion: string,
    newVersion: string,
    changes: Array<{
      id: string;
      breaking: boolean;
      severity: string;
      [key: string]: unknown;
    }>
  ) {
    const breakingChanges = changes.filter((change) => change.breaking).length;
    return {
      comparisonId,
      oldVersion,
      newVersion,
      totalChanges: changes.length,
      breakingChanges,
      nonBreakingChanges: changes.length - breakingChanges,
      changes
    };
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

  private async assertProviderOwner(ownerId: string, projectId: string, providerId: string) {
    const provider = await this.prisma.apiProvider.findFirst({
      where: {
        id: providerId,
        projectId,
        project: { ownerId }
      },
      select: { id: true }
    });

    if (!provider) {
      throw new NotFoundException({
        code: 'PROVIDER_NOT_FOUND',
        message: 'API provider not found'
      });
    }
  }

  private async assertContractOwner(ownerId: string, id: string) {
    const contract = await this.prisma.contract.findFirst({
      where: {
        id,
        provider: { project: { ownerId } }
      },
      include: {
        provider: {
          include: {
            project: { select: { id: true, ownerId: true } }
          }
        }
      }
    });

    if (!contract) {
      throw this.contractNotFound();
    }

    return contract;
  }

  private async nextVersionLabel(contractId: string) {
    const count = await this.prisma.contractVersion.count({ where: { contractId } });
    return `v${count + 1}`;
  }

  private contractNotFound() {
    return new NotFoundException({
      code: 'CONTRACT_NOT_FOUND',
      message: 'Contract not found'
    });
  }

  private versionNotFound() {
    return new NotFoundException({
      code: 'CONTRACT_VERSION_NOT_FOUND',
      message: 'Contract version not found'
    });
  }
}

function contractInclude() {
  return {
    provider: { include: { project: { select: { id: true, name: true } } } },
    versions: { orderBy: { createdAt: 'desc' as const } },
    changes: {
      orderBy: [{ breaking: 'desc' as const }, { createdAt: 'desc' as const }],
      take: 20,
      include: {
        oldVersion: { select: { id: true, versionLabel: true } },
        newVersion: { select: { id: true, versionLabel: true } },
        findings: true,
        _count: { select: { impacts: true } }
      }
    },
    _count: { select: { versions: true, changes: true } }
  };
}

function comparisonHash(contractId: string, oldVersionId: string, newVersionId: string) {
  return createHash('sha256').update(`${contractId}:${oldVersionId}:${newVersionId}`).digest('hex');
}

function toJson(value: unknown) {
  return value as Prisma.InputJsonValue;
}

function toNullableJson(value: unknown | null) {
  return value === null ? Prisma.JsonNull : value as Prisma.InputJsonValue;
}

function findingTitle(change: ContractChangeResult) {
  const endpoint = change.path && change.method ? `${change.method} ${change.path}: ` : '';
  return `${endpoint}${change.summary}`.slice(0, 255);
}

function orderChanges(sort?: string) {
  if (sort === 'endpoint') {
    return [{ path: 'asc' as const }, { method: 'asc' as const }, { severity: 'asc' as const }];
  }
  if (sort === 'changeType') {
    return [{ changeType: 'asc' as const }];
  }
  if (sort === 'createdAt') {
    return [{ createdAt: 'desc' as const }];
  }
  return [{ breaking: 'desc' as const }, { severity: 'asc' as const }, { createdAt: 'desc' as const }];
}

function assertSpecificationSize(specification: string) {
  const maxBytes = Number(process.env.OPENAPI_MAX_UPLOAD_BYTES || 5 * 1024 * 1024);
  if (Buffer.byteLength(specification, 'utf8') > maxBytes) {
    throw new BadRequestException({
      code: 'OPENAPI_SPEC_TOO_LARGE',
      message: 'OpenAPI specification exceeds the configured size limit.'
    });
  }
}

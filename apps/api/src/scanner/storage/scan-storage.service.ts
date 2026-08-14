import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ImpactCandidate } from '../matching/impact-analyzer';
import { DetectedApiUsage, SourceFileCandidate } from '../scanner.types';

@Injectable()
export class ScanStorageService {
  constructor(private readonly prisma: PrismaService) {}

  createScan(data: Prisma.ScanCreateInput) {
    return this.prisma.scan.create({ data });
  }

  updateScan(id: string, data: Prisma.ScanUpdateInput) {
    return this.prisma.scan.update({ where: { id }, data, include: scanInclude() });
  }

  async storeFiles(scanId: string, files: SourceFileCandidate[]) {
    if (files.length === 0) {
      return;
    }
    await this.prisma.scanFile.createMany({
      data: files.map((file) => ({
        scanId,
        filePath: file.relativePath,
        language: file.language,
        size: file.size,
        status: file.status,
        errorMessage: file.errorMessage
      }))
    });
  }

  async storeUsages(scanId: string, consumerId: string, usages: DetectedApiUsage[]) {
    if (usages.length === 0) {
      return;
    }
    await this.prisma.apiUsage.createMany({
      data: usages.map((usage) => ({
        scanId,
        consumerId,
        filePath: usage.filePath,
        lineNumber: usage.lineNumber,
        columnNumber: usage.columnNumber,
        symbol: usage.symbol,
        usageType: usage.usageType,
        endpoint: usage.endpoint,
        httpMethod: usage.httpMethod,
        propertyPath: usage.propertyPath,
        accessType: usage.accessType,
        dynamicAccess: usage.dynamicAccess ?? false,
        confidence: usage.confidence,
        snippet: usage.snippet
      }))
    });
  }

  async storeImpacts(impacts: ImpactCandidate[]) {
    if (impacts.length === 0) {
      return;
    }
    await this.prisma.consumerImpact.createMany({
      data: impacts.map((impact) => ({
        consumerId: impact.consumerId,
        contractChangeId: impact.contractChangeId,
        scanId: impact.scanId,
        filePath: impact.filePath,
        lineNumber: impact.lineNumber,
        columnNumber: impact.columnNumber,
        symbol: impact.symbol,
        usageType: impact.usageType,
        propertyPath: impact.propertyPath,
        endpoint: impact.endpoint,
        httpMethod: impact.httpMethod,
        confidence: impact.confidence,
        message: impact.message,
        snippet: impact.snippet
      }))
    });
  }
}

export function scanInclude() {
  return {
    consumer: { include: { project: { select: { id: true, name: true } } } },
    files: { orderBy: { filePath: 'asc' as const } },
    apiUsages: { orderBy: [{ filePath: 'asc' as const }, { lineNumber: 'asc' as const }] },
    impacts: {
      include: {
        contractChange: {
          include: {
            contract: { include: { provider: true } },
            oldVersion: { select: { id: true, versionLabel: true } },
            newVersion: { select: { id: true, versionLabel: true } }
          }
        },
        consumer: true
      },
      orderBy: [{ confidence: 'asc' as const }, { filePath: 'asc' as const }, { lineNumber: 'asc' as const }]
    }
  };
}

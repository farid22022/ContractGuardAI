import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException
} from '@nestjs/common';
import {
  ImpactStatus,
  ScanFileStatus,
  ScanSourceType,
  ScanStatus
} from '@prisma/client';
import { readFile } from 'fs/promises';
import ts from 'typescript';
import { PrismaService } from '../prisma/prisma.service';
import { ApiCallAnalyzer } from './analysis/api-call-analyzer';
import { ZipExtractorService } from './archive/zip-extractor.service';
import { FileDiscoveryService } from './discovery/file-discovery.service';
import { ImpactAnalyzer } from './matching/impact-analyzer';
import { TypescriptParserService } from './parser/typescript-parser.service';
import { ScanStorageService, scanInclude } from './storage/scan-storage.service';
import { DetectedApiUsage, FunctionEndpoint, SourceFileCandidate } from './scanner.types';

type UploadedArchive = {
  originalname: string;
  buffer: Buffer;
};

type ConsumerWithProject = {
  id: string;
  name: string;
  localPath: string | null;
  projectId: string;
  project: { id: string; ownerId: string };
};

@Injectable()
export class ScannerService {
  private readonly logger = new Logger(ScannerService.name);
  private readonly analyzer = new ApiCallAnalyzer();

  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: FileDiscoveryService,
    private readonly parser: TypescriptParserService,
    private readonly storage: ScanStorageService,
    private readonly impactAnalyzer: ImpactAnalyzer,
    private readonly zipExtractor: ZipExtractorService
  ) {}

  async scanLocal(ownerId: string, consumerId: string) {
    const consumer = await this.assertConsumerOwner(ownerId, consumerId);
    if (!consumer.localPath) {
      throw new BadRequestException({
        code: 'LOCAL_PATH_REQUIRED',
        message: 'Set a local path on this consumer before starting a local scan.'
      });
    }

    const rootPath = await this.discovery.verifyLocalRoot(consumer.localPath);
    return this.runScan(consumer, rootPath, ScanSourceType.LOCAL);
  }

  async scanArchive(ownerId: string, consumerId: string, file: UploadedArchive | undefined) {
    const consumer = await this.assertConsumerOwner(ownerId, consumerId);
    if (!file) {
      throw new BadRequestException({
        code: 'ARCHIVE_REQUIRED',
        message: 'Upload a ZIP archive to scan.'
      });
    }
    if (!file.originalname.toLowerCase().endsWith('.zip')) {
      throw new BadRequestException({
        code: 'ZIP_REQUIRED',
        message: 'Only ZIP source archives are supported.'
      });
    }

    const extracted = await this.zipExtractor.extract(file.buffer);
    try {
      return await this.runScan(consumer, extracted.root, ScanSourceType.ZIP);
    } finally {
      await extracted.cleanup();
    }
  }

  async findScans(ownerId: string, consumerId: string) {
    await this.assertConsumerOwner(ownerId, consumerId);
    return this.prisma.scan.findMany({
      where: { consumerId },
      include: {
        consumer: true,
        _count: { select: { files: true, apiUsages: true, impacts: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async findScan(ownerId: string, scanId: string) {
    const scan = await this.prisma.scan.findFirst({
      where: {
        id: scanId,
        consumer: { project: { ownerId } }
      },
      include: scanInclude()
    });

    if (!scan) {
      throw this.scanNotFound();
    }

    return scan;
  }

  async report(ownerId: string, scanId: string) {
    const scan = await this.findScan(ownerId, scanId);
    return {
      scanId: scan.id,
      consumer: scan.consumer.name,
      status: scan.status,
      sourceType: scan.sourceType,
      rootPath: scan.rootPath,
      filesScanned: scan.filesScanned,
      filesSkipped: scan.filesSkipped,
      apiUsages: scan.usagesFound,
      impactsFound: scan.impactsFound,
      durationMs: scan.durationMs,
      generatedAt: new Date().toISOString(),
      usages: scan.apiUsages,
      impacts: scan.impacts
    };
  }

  async findConsumerImpacts(ownerId: string, consumerId: string) {
    await this.assertConsumerOwner(ownerId, consumerId);
    return this.prisma.consumerImpact.findMany({
      where: { consumerId },
      include: impactInclude(),
      orderBy: [{ status: 'asc' }, { confidence: 'asc' }, { createdAt: 'desc' }]
    });
  }

  async findChangeImpacts(ownerId: string, changeId: string) {
    await this.assertChangeOwner(ownerId, changeId);
    return this.prisma.consumerImpact.findMany({
      where: { contractChangeId: changeId },
      include: impactInclude(),
      orderBy: [{ status: 'asc' }, { confidence: 'asc' }, { filePath: 'asc' }]
    });
  }

  async findImpact(ownerId: string, impactId: string) {
    const impact = await this.prisma.consumerImpact.findFirst({
      where: {
        id: impactId,
        consumer: { project: { ownerId } }
      },
      include: impactInclude()
    });

    if (!impact) {
      throw new NotFoundException({
        code: 'IMPACT_NOT_FOUND',
        message: 'Consumer impact not found'
      });
    }

    return impact;
  }

  async updateImpactStatus(ownerId: string, impactId: string, status: ImpactStatus) {
    const impact = await this.findImpact(ownerId, impactId);
    return this.prisma.consumerImpact.update({
      where: { id: impact.id },
      data: { status },
      include: impactInclude()
    });
  }

  private async runScan(
    consumer: ConsumerWithProject,
    rootPath: string,
    sourceType: ScanSourceType
  ) {
    const startedAt = new Date();
    const scan = await this.storage.createScan({
      consumer: { connect: { id: consumer.id } },
      status: ScanStatus.RUNNING,
      sourceType,
      rootPath,
      startedAt
    });

    this.logger.log(`scan started consumer=${consumer.id} scan=${scan.id}`);

    try {
      const files = await this.discovery.discover(rootPath);
      const usages = await this.analyzeFiles(files);
      const changes = await this.prisma.contractChange.findMany({
        where: {
          breaking: true,
          contract: { provider: { projectId: consumer.projectId } }
        }
      });
      const impacts = this.impactAnalyzer.analyze({
        consumerId: consumer.id,
        scanId: scan.id,
        changes,
        usages
      });

      await this.storage.storeFiles(scan.id, files);
      await this.storage.storeUsages(scan.id, consumer.id, usages);
      await this.storage.storeImpacts(impacts);

      const completedAt = new Date();
      const filesScanned = files.filter((file) => file.status === ScanFileStatus.SCANNED).length;
      const filesSkipped = files.filter((file) => file.status === ScanFileStatus.SKIPPED).length;
      const failedFiles = files.filter((file) => file.status === ScanFileStatus.FAILED).length;
      const result = await this.storage.updateScan(scan.id, {
        status: ScanStatus.COMPLETED,
        completedAt,
        durationMs: completedAt.getTime() - startedAt.getTime(),
        filesScanned,
        filesSkipped: filesSkipped + failedFiles,
        usagesFound: usages.length,
        impactsFound: impacts.length
      });

      this.logger.log(
        `scan completed consumer=${consumer.id} scan=${scan.id} files=${filesScanned} skipped=${filesSkipped + failedFiles} usages=${usages.length} impacts=${impacts.length}`
      );

      return result;
    } catch (error) {
      const completedAt = new Date();
      const message = error instanceof Error ? error.message : 'Scan failed.';
      this.logger.error(`scan failed consumer=${consumer.id} scan=${scan.id}: ${message}`);
      return this.storage.updateScan(scan.id, {
        status: ScanStatus.FAILED,
        completedAt,
        durationMs: completedAt.getTime() - startedAt.getTime(),
        errorMessage: message
      });
    }
  }

  private async analyzeFiles(files: SourceFileCandidate[]) {
    const parsedFiles: Array<{
      file: SourceFileCandidate;
      sourceText: string;
      sourceFile: ts.SourceFile;
    }> = [];
    const functionEndpoints = new Map<string, FunctionEndpoint>();
    const usages: DetectedApiUsage[] = [];

    for (const file of files) {
      if (file.status !== ScanFileStatus.SCANNED) {
        continue;
      }

      try {
        const sourceText = await readFile(file.absolutePath, 'utf8');
        const sourceFile = this.parser.parse(sourceText, file.relativePath, file.language);
        const parseDiagnostics = diagnosticsFor(sourceFile);
        if (parseDiagnostics.length > 0) {
          file.status = ScanFileStatus.FAILED;
          file.errorMessage = diagnosticMessage(parseDiagnostics[0]);
          continue;
        }

        const endpoints = this.analyzer.collectFunctionEndpoints(sourceFile, file.language);
        for (const endpoint of endpoints) {
          if (!functionEndpoints.has(endpoint.name)) {
            functionEndpoints.set(endpoint.name, endpoint);
          }
        }
        parsedFiles.push({ file, sourceText, sourceFile });
      } catch (error) {
        file.status = ScanFileStatus.FAILED;
        file.errorMessage = error instanceof Error ? error.message.slice(0, 500) : 'FILE_READ_FAILED';
      }
    }

    for (const parsed of parsedFiles) {
      const result = this.analyzer.analyze(
        parsed.sourceFile,
        parsed.file.relativePath,
        parsed.file.language,
        functionEndpoints
      );
      usages.push(...result.usages);
    }

    return usages;
  }

  private async assertConsumerOwner(ownerId: string, consumerId: string): Promise<ConsumerWithProject> {
    const consumer = await this.prisma.consumer.findFirst({
      where: { id: consumerId, project: { ownerId } },
      include: { project: { select: { id: true, ownerId: true } } }
    });

    if (!consumer) {
      throw new NotFoundException({
        code: 'CONSUMER_NOT_FOUND',
        message: 'Consumer application not found'
      });
    }

    return consumer;
  }

  private async assertChangeOwner(ownerId: string, changeId: string) {
    const change = await this.prisma.contractChange.findFirst({
      where: {
        id: changeId,
        contract: { provider: { project: { ownerId } } }
      },
      select: { id: true }
    });

    if (!change) {
      throw new NotFoundException({
        code: 'CONTRACT_CHANGE_NOT_FOUND',
        message: 'Contract change not found'
      });
    }
  }

  private scanNotFound() {
    return new NotFoundException({
      code: 'SCAN_NOT_FOUND',
      message: 'Scan not found'
    });
  }
}

function impactInclude() {
  return {
    consumer: { include: { project: { select: { id: true, name: true } } } },
    scan: { select: { id: true, status: true, createdAt: true, completedAt: true } },
    contractChange: {
      include: {
        contract: { include: { provider: true } },
        oldVersion: { select: { id: true, versionLabel: true } },
        newVersion: { select: { id: true, versionLabel: true } }
      }
    }
  };
}

function diagnosticMessage(diagnostic: ts.Diagnostic | undefined) {
  if (!diagnostic) {
    return 'PARSE_FAILED';
  }
  return ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ').slice(0, 500);
}

function diagnosticsFor(sourceFile: ts.SourceFile) {
  const parsed = sourceFile as ts.SourceFile & { parseDiagnostics?: readonly ts.Diagnostic[] };
  return parsed.parseDiagnostics ?? [];
}

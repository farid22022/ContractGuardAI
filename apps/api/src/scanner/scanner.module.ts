import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ApiCallAnalyzer } from './analysis/api-call-analyzer';
import { ZipExtractorService } from './archive/zip-extractor.service';
import { FileDiscoveryService } from './discovery/file-discovery.service';
import { ContractMatcher } from './matching/contract-matcher';
import { ImpactAnalyzer } from './matching/impact-analyzer';
import { TypescriptParserService } from './parser/typescript-parser.service';
import { ScannerController } from './scanner.controller';
import { ScannerService } from './scanner.service';
import { ScanStorageService } from './storage/scan-storage.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [ScannerController],
  providers: [
    ApiCallAnalyzer,
    ContractMatcher,
    FileDiscoveryService,
    ImpactAnalyzer,
    ScannerService,
    ScanStorageService,
    TypescriptParserService,
    ZipExtractorService
  ],
  exports: [ScannerService]
})
export class ScannerModule {}

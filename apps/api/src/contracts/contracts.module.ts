import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ContractsController } from './contracts.controller';
import { ContractsService } from './contracts.service';
import { OpenApiParserService } from './openapi/openapi-parser.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [ContractsController],
  providers: [ContractsService, OpenApiParserService],
  exports: [ContractsService, OpenApiParserService]
})
export class ContractsModule {}

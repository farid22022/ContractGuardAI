import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { FindingsController } from './findings.controller';
import { FindingsService } from './findings.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [FindingsController],
  providers: [FindingsService],
  exports: [FindingsService]
})
export class FindingsModule {}

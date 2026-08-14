import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ContractValidationService } from './contract-validation.service';
import { DockerService } from './docker.service';
import { MockDockerService } from './mock-docker.service';
import { PackageManagerService } from './package-manager.service';
import { PatchApplicationService } from './patch-application.service';
import { PactService } from './pact.service';
import { RepairVerificationService } from './repair-verification.service';
import { RepairWorkspaceService } from './repair-workspace.service';
import { ValidationController } from './validation.controller';
import { ValidationOrchestratorService } from './validation-orchestrator.service';
import { ValidationQueueService } from './validation-queue.service';
import { ValidationService } from './validation.service';

@Module({
  imports: [AuthModule, PrismaModule, ActivityModule],
  controllers: [ValidationController],
  providers: [
    ValidationService,
    ValidationQueueService,
    ValidationOrchestratorService,
    RepairWorkspaceService,
    PatchApplicationService,
    DockerService,
    MockDockerService,
    PackageManagerService,
    ContractValidationService,
    PactService,
    RepairVerificationService
  ],
  exports: [ValidationService, ValidationQueueService, DockerService]
})
export class ValidationModule {}

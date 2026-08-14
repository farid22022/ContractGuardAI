import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module';
import { AuthModule } from '../auth/auth.module';
import { ContractsModule } from '../contracts/contracts.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SecurityModule } from '../security/security.module';
import { GitHubApiClientService } from './github-api-client.service';
import { GitHubAnalysisService } from './github-analysis.service';
import { GitHubController, GitHubProjectController } from './github.controller';
import { GitHubService } from './github.service';
import { GitHubWebhookController } from './github-webhook.controller';

@Module({
  imports: [AuthModule, PrismaModule, ContractsModule, ActivityModule, SecurityModule],
  controllers: [GitHubController, GitHubProjectController, GitHubWebhookController],
  providers: [GitHubApiClientService, GitHubService, GitHubAnalysisService],
  exports: [GitHubService, GitHubAnalysisService]
})
export class GitHubModule {}

import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SecurityModule } from '../security/security.module';
import { AgentOrchestratorService } from './agent/agent-orchestrator.service';
import { AgentStateService } from './agent/agent-state.service';
import { ContractAgentService } from './agent/contract-agent.service';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { ContextBuilderService } from './context/context-builder.service';
import { MockOllamaClient } from './ollama/mock-ollama.client';
import { OllamaClient } from './ollama/ollama.client';
import { OllamaService } from './ollama/ollama.service';
import { AiOutputValidator } from './validation/ai-output-validator';
import { PatchValidatorService } from './validation/patch-validator';

@Module({
  imports: [AuthModule, PrismaModule, ActivityModule, SecurityModule],
  controllers: [AiController],
  providers: [
    AiService,
    AgentStateService,
    AgentOrchestratorService,
    ContractAgentService,
    ContextBuilderService,
    OllamaClient,
    MockOllamaClient,
    OllamaService,
    AiOutputValidator,
    PatchValidatorService
  ],
  exports: [AiService, OllamaService]
})
export class AiModule {}

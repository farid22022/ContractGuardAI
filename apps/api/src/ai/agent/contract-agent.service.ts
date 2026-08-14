import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AgentTaskStatus,
  AgentTaskType,
  AiRunStatus,
  Prisma,
  RepairAuditAction,
  RepairProposalStatus
} from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AgentContext, AiPrompt, AiPromptMessage, PROMPT_VERSION, TokenUsage } from '../ai.types';
import { ContextBuilderService } from '../context/context-builder.service';
import { OllamaRequestError } from '../ollama/ollama.client';
import { OllamaService } from '../ollama/ollama.service';
import { buildImpactAnalysisPrompt } from '../prompts/impact-analysis.prompt';
import { buildPatchGenerationPrompt } from '../prompts/patch-generation.prompt';
import { correctionMessage } from '../prompts/prompt-utils';
import { buildRepairPlanningPrompt } from '../prompts/repair-planning.prompt';
import { buildTestGenerationPrompt } from '../prompts/test-generation.prompt';
import {
  AiOutputValidator,
  ImpactAnalysisOutput,
  PatchProposalOutput,
  RepairPlanOutput,
  TestProposalOutput
} from '../validation/ai-output-validator';
import { PatchValidatorService } from '../validation/patch-validator';

const defaultMaxAgentSteps = 5;

type TaskValidator<T> = (content: string) =>
  | { valid: true; value: T }
  | { valid: false; error: string };

class AgentRunError extends Error {
  constructor(
    message: string,
    readonly status: AiRunStatus = AiRunStatus.FAILED
  ) {
    super(message);
  }
}

@Injectable()
export class ContractAgentService {
  private readonly logger = new Logger(ContractAgentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly contextBuilder: ContextBuilderService,
    private readonly ollama: OllamaService,
    private readonly validator: AiOutputValidator,
    private readonly patchValidator: PatchValidatorService
  ) {}

  async execute(ownerId: string, userId: string, aiRunId: string) {
    const startedAt = new Date();
    let impactId: string | null = null;

    try {
      const run = await this.prisma.aiRun.findFirst({
        where: {
          id: aiRunId,
          project: { ownerId }
        },
        select: { id: true, impactId: true }
      });

      if (!run) {
        throw new AgentRunError('AI run not found.');
      }

      impactId = run.impactId;
      await this.prisma.aiRun.update({
        where: { id: aiRunId },
        data: {
          status: AiRunStatus.RUNNING,
          startedAt
        }
      });

      const status = await this.ollama.status();
      if (!status.available) {
        throw new AgentRunError(status.reason ?? 'Ollama is unavailable.');
      }

      const context = await this.contextBuilder.build(ownerId, run.impactId);
      await this.prisma.aiRun.update({
        where: { id: aiRunId },
        data: { inputHash: this.contextBuilder.inputHash(context) }
      });

      this.assertStepAllowed(1);
      const impactAnalysis = await this.runTask(
        aiRunId,
        buildImpactAnalysisPrompt(context),
        (content) => this.validator.impactAnalysis(content),
        impactSummary
      );
      this.assertStepAllowed(2);
      const repairPlan = await this.runTask(
        aiRunId,
        buildRepairPlanningPrompt(context, impactAnalysis),
        (content) => this.validator.repairPlan(content),
        repairPlanSummary
      );
      this.assertStepAllowed(3);
      const patchProposal = await this.runTask(
        aiRunId,
        buildPatchGenerationPrompt(context, impactAnalysis, repairPlan),
        (content) => this.validator.patchProposal(content),
        patchSummary
      );

      const patchValidation = this.patchValidator.validate(context, patchProposal);
      if (!patchValidation.valid) {
        await this.storeRepairProposal({
          aiRunId,
          userId,
          context,
          impactAnalysis,
          repairPlan,
          patchProposal,
          testProposal: null,
          status: RepairProposalStatus.INVALID,
          diff: patchValidation.diff,
          proposedCode: patchValidation.proposedCode,
          validationMessage: patchValidation.message,
          risk: 'HIGH'
        });
        await this.failTask(
          aiRunId,
          AgentTaskType.PATCH_PROPOSAL,
          patchValidation.message,
          AgentTaskStatus.FAILED
        );
        throw new AgentRunError('The proposed patch could not be safely validated.');
      }

      this.assertStepAllowed(4);
      const testProposal = await this.runTask(
        aiRunId,
        buildTestGenerationPrompt(context, impactAnalysis, repairPlan, patchProposal),
        (content) => this.validator.testProposal(content),
        testSummary
      );
      const proposal = await this.storeRepairProposal({
        aiRunId,
        userId,
        context,
        impactAnalysis,
        repairPlan,
        patchProposal,
        testProposal,
        status: RepairProposalStatus.PROPOSED,
        diff: patchValidation.diff,
        proposedCode: patchValidation.proposedCode,
        validationMessage: patchValidation.message,
        risk: patchValidation.risk
      });

      const completedAt = new Date();
      const aggregateUsage = await this.aggregateUsage(aiRunId);
      await this.prisma.aiRun.update({
        where: { id: aiRunId },
        data: {
          status: AiRunStatus.COMPLETED,
          completedAt,
          durationMs: completedAt.getTime() - startedAt.getTime(),
          outputHash: sha256({ impactAnalysis, repairPlan, patchProposal, testProposal, proposalId: proposal.id }),
          ...aggregateUsage
        }
      });
    } catch (error) {
      const completedAt = new Date();
      const message = errorMessage(error);
      const status = error instanceof AgentRunError ? error.status : classifyStatus(error);
      await this.prisma.aiRun.update({
        where: { id: aiRunId },
        data: {
          status,
          completedAt,
          durationMs: completedAt.getTime() - startedAt.getTime(),
          errorMessage: message
        }
      }).catch(() => undefined);
      this.logger.warn(`ai run failed run=${aiRunId}: ${message}`);
    }
  }

  private async runTask<T>(
    aiRunId: string,
    prompt: AiPrompt,
    validate: TaskValidator<T>,
    summarize: (output: T) => string
  ): Promise<T> {
    const taskStartedAt = new Date();
    await this.prisma.agentTask.upsert({
      where: {
        aiRunId_taskType: {
          aiRunId,
          taskType: prompt.taskType
        }
      },
      update: {
        status: AgentTaskStatus.RUNNING,
        startedAt: taskStartedAt,
        errorMessage: null,
        inputSummary: summarizePrompt(prompt.messages)
      },
      create: {
        aiRunId,
        taskType: prompt.taskType,
        status: AgentTaskStatus.RUNNING,
        promptVersion: PROMPT_VERSION,
        startedAt: taskStartedAt,
        inputSummary: summarizePrompt(prompt.messages)
      }
    });

    try {
      const first = await this.safeGenerate(prompt.taskType, prompt.messages);
      let validation = validate(first.content);
      let generation = first;

      if (!validation.valid) {
        const retryMessages = [
          ...prompt.messages,
          { role: 'assistant', content: first.content.slice(0, 4000) } satisfies AiPromptMessage,
          correctionMessage(validation.error)
        ];
        generation = await this.safeGenerate(prompt.taskType, retryMessages);
        validation = validate(generation.content);
      }

      if (!validation.valid) {
        await this.failTask(aiRunId, prompt.taskType, 'The model returned an invalid response.');
        throw new AgentRunError('The model returned an invalid response.');
      }

      const completedAt = new Date();
      await this.prisma.agentTask.update({
        where: {
          aiRunId_taskType: {
            aiRunId,
            taskType: prompt.taskType
          }
        },
        data: {
          status: AgentTaskStatus.COMPLETED,
          completedAt,
          durationMs: completedAt.getTime() - taskStartedAt.getTime(),
          outputSummary: summarize(validation.value),
          ...usageData(generation.usage)
        }
      });

      return validation.value;
    } catch (error) {
      const status = error instanceof AgentRunError && error.status === AiRunStatus.TIMEOUT
        ? AgentTaskStatus.TIMEOUT
        : AgentTaskStatus.FAILED;
      await this.failTask(aiRunId, prompt.taskType, errorMessage(error), status);
      throw error;
    }
  }

  private async safeGenerate(taskType: AgentTaskType, messages: AiPromptMessage[]) {
    try {
      return await this.ollama.generate({ taskType, messages });
    } catch (error) {
      if (error instanceof OllamaRequestError && error.code === 'TIMEOUT') {
        throw new AgentRunError('AI analysis timed out.', AiRunStatus.TIMEOUT);
      }
      throw new AgentRunError(errorMessage(error));
    }
  }

  private async failTask(
    aiRunId: string,
    taskType: AgentTaskType,
    errorMessageText: string,
    status: AgentTaskStatus = AgentTaskStatus.FAILED
  ) {
    const completedAt = new Date();
    await this.prisma.agentTask.upsert({
      where: {
        aiRunId_taskType: {
          aiRunId,
          taskType
        }
      },
      update: {
        status,
        completedAt,
        errorMessage: errorMessageText
      },
      create: {
        aiRunId,
        taskType,
        status,
        promptVersion: PROMPT_VERSION,
        completedAt,
        errorMessage: errorMessageText
      }
    });
  }

  private async storeRepairProposal(input: {
    aiRunId: string;
    userId: string;
    context: AgentContext;
    impactAnalysis: ImpactAnalysisOutput;
    repairPlan: RepairPlanOutput;
    patchProposal: PatchProposalOutput;
    testProposal: TestProposalOutput | null;
    status: RepairProposalStatus;
    diff: string;
    proposedCode: string;
    validationMessage: string;
    risk: 'LOW' | 'MEDIUM' | 'HIGH';
  }) {
    const tests = input.testProposal?.tests ?? [];
    const proposalHash = sha256({
      impactAnalysis: input.impactAnalysis,
      repairPlan: input.repairPlan,
      patchProposal: input.patchProposal,
      tests,
      status: input.status
    });

    return this.prisma.repairProposal.create({
      data: {
        aiRunId: input.aiRunId,
        impactId: input.context.impact.id,
        title: proposalTitle(input.context),
        summary: input.patchProposal.summary,
        reasoning: proposalReasoning(input.impactAnalysis, input.repairPlan),
        confidence: input.patchProposal.confidence,
        risk: input.risk,
        status: input.status,
        originalFilePath: input.context.code.filePath,
        originalCode: input.context.code.originalCode,
        proposedCode: input.proposedCode,
        diff: input.diff,
        validationMessage: input.validationMessage,
        originalCodeHash: sha256(input.context.code.originalCode),
        proposalHash,
        tests: {
          create: tests.map((test) => ({
            framework: input.testProposal?.framework ?? input.context.profile.testFramework ?? 'UNKNOWN',
            testType: 'CONTRACT_REPAIR',
            filePath: test.filePath,
            testCode: test.testCode,
            reason: test.reason
          }))
        },
        auditLogs: {
          create: {
            userId: input.userId,
            action: RepairAuditAction.AI_GENERATED,
            metadata: {
              promptVersion: PROMPT_VERSION,
              model: this.ollama.model,
              status: input.status
            } as Prisma.InputJsonValue
          }
        }
      },
      include: {
        tests: true
      }
    });
  }

  private async aggregateUsage(aiRunId: string) {
    const tasks = await this.prisma.agentTask.findMany({
      where: { aiRunId },
      select: { promptTokens: true, completionTokens: true, totalTokens: true }
    });

    return {
      promptTokens: nullableSum(tasks.map((task) => task.promptTokens)),
      completionTokens: nullableSum(tasks.map((task) => task.completionTokens)),
      totalTokens: nullableSum(tasks.map((task) => task.totalTokens))
    };
  }

  private assertStepAllowed(stepNumber: number) {
    const configuredMaxSteps = readInteger(
      this.config.get<string>('AI_MAX_AGENT_STEPS') ?? this.config.get<string>('AI_MAX_STEPS'),
      defaultMaxAgentSteps
    );
    const maxSteps = Math.min(configuredMaxSteps, defaultMaxAgentSteps);
    if (stepNumber > maxSteps) {
      throw new AgentRunError(`Maximum agent steps reached (${maxSteps}).`);
    }
  }
}

function impactSummary(output: ImpactAnalysisOutput) {
  return output.summary.slice(0, 1000);
}

function repairPlanSummary(output: RepairPlanOutput) {
  return output.strategy.slice(0, 1000);
}

function patchSummary(output: PatchProposalOutput) {
  return output.summary.slice(0, 1000);
}

function testSummary(output: TestProposalOutput) {
  return `${output.framework}: ${output.tests.length} proposed test${output.tests.length === 1 ? '' : 's'}`;
}

function proposalTitle(context: AgentContext) {
  const target = context.impact.propertyPath ?? context.impact.endpoint ?? context.contract.summary;
  return `Repair ${target}`.slice(0, 255);
}

function proposalReasoning(impact: ImpactAnalysisOutput, plan: RepairPlanOutput) {
  return [
    impact.explanation,
    '',
    `Repair strategy: ${plan.strategy}`,
    '',
    'Steps:',
    ...plan.steps.map((step, index) => `${index + 1}. ${step}`),
    ...(plan.risks.length > 0 ? ['', 'Risks:', ...plan.risks.map((risk) => `- ${risk}`)] : [])
  ].join('\n');
}

function summarizePrompt(messages: AiPromptMessage[]) {
  const last = messages[messages.length - 1]?.content ?? '';
  return last.slice(0, 1000);
}

function usageData(usage: TokenUsage) {
  return {
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    totalTokens: usage.totalTokens
  };
}

function nullableSum(values: Array<number | null>) {
  const present = values.filter((value): value is number => typeof value === 'number');
  return present.length > 0 ? present.reduce((sum, value) => sum + value, 0) : null;
}

function classifyStatus(error: unknown) {
  if (error instanceof OllamaRequestError && error.code === 'TIMEOUT') {
    return AiRunStatus.TIMEOUT;
  }
  if (error instanceof AgentRunError) {
    return error.status;
  }
  return AiRunStatus.FAILED;
}

function errorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Local AI analysis failed.';
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function sha256(value: unknown) {
  return createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex');
}

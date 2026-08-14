import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AgentTaskType } from '@prisma/client';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join, resolve } from 'path';
import { AiGenerationResult, AiStatusResponse } from '../ai.types';
import { OllamaRequestError } from './ollama.client';
import { emptyTokenUsage, OllamaGenerateOptions } from './ollama.types';

@Injectable()
export class MockOllamaClient {
  constructor(private readonly config: ConfigService) {}

  get enabled() {
    return this.config.get<string>('AI_MOCK_OLLAMA') === '1';
  }

  async status(): Promise<AiStatusResponse> {
    const mode = this.config.get<string>('AI_MOCK_OLLAMA_MODE');
    const baseUrl = this.config.get<string>('OLLAMA_BASE_URL') ?? 'mock://ollama';
    const model = this.config.get<string>('OLLAMA_MODEL') ?? 'qwen2.5-coder:3b';

    if (mode === 'unavailable') {
      return {
        available: false,
        baseUrl,
        model,
        reason: 'Ollama is unavailable.'
      };
    }

    if (mode === 'model-missing') {
      return {
        available: false,
        baseUrl,
        model,
        reason: 'Configured Ollama model is not installed.'
      };
    }

    return {
      available: true,
      baseUrl,
      model
    };
  }

  async generate(options: OllamaGenerateOptions): Promise<AiGenerationResult> {
    const mode = this.config.get<string>('AI_MOCK_OLLAMA_MODE');
    if (mode === 'timeout') {
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 5));
      throw new OllamaRequestError('AI request timed out.', 'TIMEOUT');
    }
    if (mode === 'invalid-json') {
      return this.result('this is not valid json');
    }

    const fixture = fixtureNameFor(options.taskType, mode);
    const content = await readFile(join(fixtureRoot(), fixture), 'utf8');
    return this.result(content);
  }

  private result(content: string): AiGenerationResult {
    return {
      content,
      usage: emptyTokenUsage,
      durationMs: 1
    };
  }
}

function fixtureNameFor(taskType: AgentTaskType, mode: string | undefined): string {
  if (taskType === AgentTaskType.PATCH_PROPOSAL && mode === 'malicious-path') {
    return 'malicious-path.json';
  }
  if (taskType === AgentTaskType.PATCH_PROPOSAL && mode === 'oversized-patch') {
    return 'oversized-patch.json';
  }

  const fixtureByTask: Record<AgentTaskType, string> = {
    [AgentTaskType.IMPACT_ANALYSIS]: 'impact-analysis.json',
    [AgentTaskType.REPAIR_PLANNING]: 'repair-plan.json',
    [AgentTaskType.PATCH_PROPOSAL]: 'patch-proposal.json',
    [AgentTaskType.TEST_PROPOSAL]: 'test-proposal.json',
    [AgentTaskType.VALIDATION_ANALYSIS]: 'impact-analysis.json'
  };

  return fixtureByTask[taskType] ?? 'impact-analysis.json';
}

function fixtureRoot() {
  const candidates = [
    resolve(process.cwd(), 'fixtures', 'ai'),
    resolve(process.cwd(), '..', '..', 'fixtures', 'ai')
  ];
  const root = candidates.find((candidate) => existsSync(candidate));
  return root ?? candidates[0] ?? resolve(process.cwd(), 'fixtures', 'ai');
}

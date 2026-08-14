import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiGenerationResult, AiStatusResponse } from '../ai.types';
import {
  emptyTokenUsage,
  OllamaChatRequest,
  OllamaChatResponse,
  OllamaGenerateOptions,
  OllamaModelList
} from './ollama.types';

export class OllamaRequestError extends Error {
  constructor(
    message: string,
    readonly code: 'UNAVAILABLE' | 'MODEL_NOT_FOUND' | 'TIMEOUT' | 'REQUEST_FAILED'
  ) {
    super(message);
  }
}

@Injectable()
export class OllamaClient {
  constructor(private readonly config: ConfigService) {}

  get baseUrl() {
    return trimTrailingSlash(this.config.get<string>('OLLAMA_BASE_URL') ?? 'http://127.0.0.1:11434');
  }

  get model() {
    return this.config.get<string>('OLLAMA_MODEL') ?? 'qwen2.5-coder:3b';
  }

  get temperature() {
    return readFloat(this.config.get<string>('OLLAMA_TEMPERATURE'), 0.1);
  }

  get timeoutMs() {
    return readInteger(this.config.get<string>('AI_REQUEST_TIMEOUT_MS'), 120000);
  }

  async status(): Promise<AiStatusResponse> {
    try {
      const response = await fetchWithTimeout(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        timeoutMs: Math.min(this.timeoutMs, 5000)
      });

      if (!response.ok) {
        return {
          available: false,
          baseUrl: this.baseUrl,
          model: this.model,
          reason: 'Ollama is unavailable.'
        };
      }

      const data = await response.json() as OllamaModelList;
      const availableModels = data.models ?? [];
      const modelInstalled = availableModels.some((entry) =>
        [entry.name, entry.model].filter(Boolean).includes(this.model)
      );

      if (!modelInstalled) {
        return {
          available: false,
          baseUrl: this.baseUrl,
          model: this.model,
          reason: 'Configured Ollama model is not installed.'
        };
      }

      return {
        available: true,
        baseUrl: this.baseUrl,
        model: this.model
      };
    } catch (error) {
      return {
        available: false,
        baseUrl: this.baseUrl,
        model: this.model,
        reason: error instanceof OllamaRequestError && error.code === 'TIMEOUT'
          ? 'Ollama status request timed out.'
          : 'Ollama is unavailable.'
      };
    }
  }

  async generate(options: OllamaGenerateOptions): Promise<AiGenerationResult> {
    const startedAt = Date.now();
    const payload: OllamaChatRequest = {
      model: this.model,
      messages: options.messages,
      stream: false,
      format: 'json',
      options: {
        temperature: this.temperature
      }
    };

    const response = await fetchWithTimeout(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      timeoutMs: this.timeoutMs,
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new OllamaRequestError('Configured Ollama model is not installed.', 'MODEL_NOT_FOUND');
      }
      throw new OllamaRequestError('Local AI analysis failed.', 'REQUEST_FAILED');
    }

    const data = await response.json() as OllamaChatResponse;
    const content = data.message?.content ?? data.response;
    if (!content) {
      throw new OllamaRequestError('Ollama returned an empty response.', 'REQUEST_FAILED');
    }

    const promptTokens = data.prompt_eval_count ?? null;
    const completionTokens = data.eval_count ?? null;
    return {
      content,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens !== null && completionTokens !== null
          ? promptTokens + completionTokens
          : null
      },
      durationMs: Math.max(Date.now() - startedAt, nanosToMs(data.total_duration))
    };
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit & { timeoutMs: number }
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new OllamaRequestError('AI request timed out.', 'TIMEOUT');
    }
    throw new OllamaRequestError('Ollama is unavailable.', 'UNAVAILABLE');
  } finally {
    clearTimeout(timeout);
  }
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readFloat(value: string | undefined, fallback: number) {
  const parsed = Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : fallback;
}

function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, '');
}

function nanosToMs(value: number | undefined) {
  return value ? Math.round(value / 1_000_000) : 0;
}

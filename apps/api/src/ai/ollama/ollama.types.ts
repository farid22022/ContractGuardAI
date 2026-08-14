import { AgentTaskType } from '@prisma/client';
import { AiPromptMessage, TokenUsage } from '../ai.types';

export type OllamaChatRequest = {
  model: string;
  messages: AiPromptMessage[];
  stream: false;
  format?: 'json';
  options?: {
    temperature?: number;
  };
};

export type OllamaChatResponse = {
  message?: {
    role: string;
    content: string;
  };
  response?: string;
  prompt_eval_count?: number;
  eval_count?: number;
  total_duration?: number;
};

export type OllamaModelList = {
  models?: Array<{
    name?: string;
    model?: string;
  }>;
};

export type OllamaGenerateOptions = {
  taskType: AgentTaskType;
  messages: AiPromptMessage[];
};

export const emptyTokenUsage: TokenUsage = {
  promptTokens: null,
  completionTokens: null,
  totalTokens: null
};

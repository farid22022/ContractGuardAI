import { AgentTaskType } from '@prisma/client';

export const PROMPT_VERSION = 'phase4-v2';

export type AiStatusResponse = {
  available: boolean;
  baseUrl: string;
  model: string;
  reason?: string;
};

export type AiPromptMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type AiPrompt = {
  taskType: AgentTaskType;
  messages: AiPromptMessage[];
};

export type TokenUsage = {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
};

export type AiGenerationResult = {
  content: string;
  usage: TokenUsage;
  durationMs: number;
};

export type ProjectProfileContext = {
  language: string;
  framework: string | null;
  apiClient: string | null;
  testFramework: string | null;
  packageManager: string;
};

export type ContractContext = {
  method: string | null;
  path: string | null;
  changeType: string;
  category: string;
  severity: string;
  breaking: boolean;
  property: string | null;
  summary: string;
  description: string;
  oldValue: unknown;
  newValue: unknown;
  oldVersion: string;
  newVersion: string;
};

export type ConsumerContext = {
  id: string;
  name: string;
  language: string;
  framework: string | null;
  localPath: string | null;
};

export type ImpactContext = {
  id: string;
  filePath: string;
  lineNumber: number;
  columnNumber: number;
  usageType: string;
  propertyPath: string | null;
  endpoint: string | null;
  httpMethod: string | null;
  confidence: string;
  message: string;
  snippet: string | null;
};

export type CodeContext = {
  filePath: string;
  absolutePath: string | null;
  rootPath: string | null;
  startLine: number;
  endLine: number;
  snippet: string;
  originalCode: string;
  sourceAvailable: boolean;
  relatedFiles: RelatedFileContext[];
  relatedTests: RelatedFileContext[];
};

export type RelatedFileContext = {
  filePath: string;
  snippet: string;
};

export type AgentContext = {
  project: {
    id: string;
    name: string;
  };
  contract: ContractContext;
  consumer: ConsumerContext;
  impact: ImpactContext;
  code: CodeContext;
  profile: ProjectProfileContext;
};

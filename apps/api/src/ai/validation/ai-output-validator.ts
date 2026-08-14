import { Injectable } from '@nestjs/common';

export type ImpactAnalysisOutput = {
  summary: string;
  explanation: string;
  evidence: string[];
  runtimeImpact: string;
  confidence: AiConfidenceValue;
};

export type RepairPlanOutput = {
  strategy: string;
  steps: string[];
  affectedFiles: string[];
  risks: string[];
  confidence: AiConfidenceValue;
};

export type PatchProposalOutput = {
  summary: string;
  files: Array<{
    path: string;
    diff: string;
  }>;
  confidence: AiConfidenceValue;
  risk: RepairRiskValue;
};

export type TestProposalOutput = {
  framework: string;
  tests: Array<{
    filePath: string;
    testCode: string;
    reason: string;
  }>;
};

type AiConfidenceValue = 'HIGH' | 'MEDIUM' | 'LOW';
type RepairRiskValue = 'LOW' | 'MEDIUM' | 'HIGH';

type ValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; error: string };

const confidenceValues = new Set(['HIGH', 'MEDIUM', 'LOW']);
const riskValues = new Set(['LOW', 'MEDIUM', 'HIGH']);

@Injectable()
export class AiOutputValidator {
  impactAnalysis(content: string): ValidationResult<ImpactAnalysisOutput> {
    return parseAndValidate(content, (value) => {
      const object = asObject(value);
      const confidence = normalizedEnum<AiConfidenceValue>(object.confidence, confidenceValues);
      if (!isString(object.summary) || !isString(object.explanation) || !isString(object.runtimeImpact)) {
        return 'summary, explanation, and runtimeImpact must be strings.';
      }
      if (!isStringArray(object.evidence) || object.evidence.length === 0) {
        return 'evidence must be a non-empty string array.';
      }
      if (!confidence) {
        return 'confidence must be HIGH, MEDIUM, or LOW.';
      }
      return {
        summary: object.summary,
        explanation: object.explanation,
        evidence: object.evidence,
        runtimeImpact: object.runtimeImpact,
        confidence
      };
    });
  }

  repairPlan(content: string): ValidationResult<RepairPlanOutput> {
    return parseAndValidate(content, (value) => {
      const object = asObject(value);
      const confidence = normalizedEnum<AiConfidenceValue>(object.confidence, confidenceValues);
      if (!isString(object.strategy)) {
        return 'strategy must be a string.';
      }
      if (!isStringArray(object.steps) || object.steps.length === 0) {
        return 'steps must be a non-empty string array.';
      }
      if (!isStringArray(object.affectedFiles)) {
        return 'affectedFiles must be a string array.';
      }
      if (!isStringArray(object.risks)) {
        return 'risks must be a string array.';
      }
      if (!confidence) {
        return 'confidence must be HIGH, MEDIUM, or LOW.';
      }
      return {
        strategy: object.strategy,
        steps: object.steps.slice(0, 10),
        affectedFiles: object.affectedFiles.slice(0, 5),
        risks: object.risks.slice(0, 10),
        confidence
      };
    });
  }

  patchProposal(content: string): ValidationResult<PatchProposalOutput> {
    return parseAndValidate(content, (value) => {
      const object = asObject(value);
      const confidence = normalizedEnum<AiConfidenceValue>(object.confidence, confidenceValues);
      const risk = normalizedEnum<RepairRiskValue>(object.risk, riskValues);
      if (!isString(object.summary)) {
        return 'summary must be a string.';
      }
      if (!Array.isArray(object.files) || object.files.length === 0) {
        return 'files must be a non-empty array.';
      }
      const files = object.files.map((file) => {
        const candidate = asObject(file);
        if (!isString(candidate.path) || !isString(candidate.diff)) {
          return null;
        }
        return { path: candidate.path, diff: candidate.diff };
      });
      if (files.some((file) => file === null)) {
        return 'each file must include path and diff strings.';
      }
      if (!confidence) {
        return 'confidence must be HIGH, MEDIUM, or LOW.';
      }
      if (!risk) {
        return 'risk must be LOW, MEDIUM, or HIGH.';
      }
      return {
        summary: object.summary,
        files: files as PatchProposalOutput['files'],
        confidence,
        risk
      };
    });
  }

  testProposal(content: string): ValidationResult<TestProposalOutput> {
    return parseAndValidate(content, (value) => {
      const object = asObject(value);
      if (!isString(object.framework)) {
        return 'framework must be a string.';
      }
      if (!Array.isArray(object.tests)) {
        return 'tests must be an array.';
      }
      const tests = object.tests.map((test) => {
        const candidate = asObject(test);
        if (!isString(candidate.filePath) || !isString(candidate.testCode) || !isString(candidate.reason)) {
          return null;
        }
        if (containsSecret(candidate.testCode) || containsSecret(candidate.reason)) {
          return null;
        }
        return {
          filePath: candidate.filePath,
          testCode: candidate.testCode,
          reason: candidate.reason
        };
      });
      if (tests.some((test) => test === null)) {
        return 'each test must include filePath, testCode, and reason strings.';
      }
      return {
        framework: object.framework,
        tests: (tests as TestProposalOutput['tests']).slice(0, 5)
      };
    });
  }
}

function parseAndValidate<T>(
  content: string,
  validate: (value: unknown) => T | string
): ValidationResult<T> {
  const parsed = parseJsonObject(content);
  if (!parsed.valid) {
    return parsed;
  }
  try {
    const result = validate(parsed.value);
    if (typeof result === 'string') {
      return { valid: false, error: result };
    }
    return { valid: true, value: result };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : 'Invalid JSON object.'
    };
  }
}

function parseJsonObject(content: string): ValidationResult<unknown> {
  const trimmed = stripCodeFence(content.trim());
  try {
    return { valid: true, value: JSON.parse(trimmed) as unknown };
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return { valid: true, value: JSON.parse(trimmed.slice(start, end + 1)) as unknown };
      } catch {
        return { valid: false, error: 'The model returned invalid JSON.' };
      }
    }
    return { valid: false, error: 'The model returned invalid JSON.' };
  }
}

function stripCodeFence(value: string) {
  if (!value.startsWith('```')) {
    return value;
  }
  return value
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected a JSON object.');
  }
  return value as Record<string, unknown>;
}

function isString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString);
}

function normalizedEnum<T extends string>(value: unknown, allowed: Set<string>): T | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.toUpperCase();
  return allowed.has(normalized) ? normalized as T : null;
}

function containsSecret(value: string) {
  return /(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:api[_-]?key|secret|token)\s*[=:]\s*[A-Za-z0-9_\-]{20,})/.test(value);
}

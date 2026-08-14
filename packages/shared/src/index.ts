export const consumerTypes = ['FRONTEND', 'BACKEND', 'SERVICE'] as const;
export type ConsumerType = (typeof consumerTypes)[number];

export const consumerLanguages = ['JAVASCRIPT', 'TYPESCRIPT'] as const;
export type ConsumerLanguage = (typeof consumerLanguages)[number];

export const packageManagers = ['NPM', 'PNPM', 'YARN'] as const;
export type PackageManager = (typeof packageManagers)[number];

export const phaseTwoFeatures = [
  'OpenAPI contract parsing',
  'Breaking-change analysis',
  'Code scanning',
  'Repair proposals',
  'Validation runs',
] as const;

export const phaseThreeFeatures = [
  'OpenAPI contract analysis',
  'Breaking-change detection',
  'JS/TS consumer scanning',
  'API usage detection',
  'Impact analysis',
] as const;

export const phaseFourFeatures = [
  'Local Ollama status',
  'AI impact explanations',
  'Repair planning',
  'Patch proposals',
  'Test proposals',
  'Developer approval workflow',
] as const;

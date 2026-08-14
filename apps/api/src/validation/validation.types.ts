import {
  ValidationRunStatus,
  ValidationStage
} from '@prisma/client';

export type PackageManagerName = 'pnpm' | 'npm' | 'yarn' | 'bun';

export type ProjectDetection = {
  rootPath: string;
  packageManager: PackageManagerName;
  scripts: Record<string, string>;
  dependencies: Set<string>;
  devDependencies: Set<string>;
  hasPact: boolean;
  hasTypescript: boolean;
};

export type ValidationPolicy = {
  requireTypecheck: boolean;
  requireTests: boolean;
  requireBuild: boolean;
  requireContractTests: boolean;
  requirePact: boolean;
  runBaseline: boolean;
  failFast: boolean;
};

export type ValidationWorkspace = {
  id: string;
  rootPath: string;
  originalPath: string;
  repairPath: string;
  logsPath: string;
};

export type ValidationCommandKind =
  | 'INSTALL'
  | 'TYPECHECK'
  | 'LINT'
  | 'TEST'
  | 'BUILD'
  | 'CONTRACT_TEST'
  | 'PACT_TEST';

export type DockerCommand = {
  kind: ValidationCommandKind;
  stage: ValidationStage;
  command: string;
  args: string[];
  display: string;
  timeoutMs: number;
  network: 'none' | 'install';
};

export type CommandResult = {
  status: ValidationRunStatus;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  summary: string;
};

export type DockerStatus = {
  available: boolean;
  version: string | null;
  reason: string | null;
  mocked: boolean;
};

export type CreatedContainer = {
  id: string;
  mocked: boolean;
};

export type PatchFile = {
  path: string;
  diff: string;
};

export type PatchApplyResult =
  | {
      applied: true;
      filesChanged: number;
      linesAdded: number;
      linesRemoved: number;
      originalHash: string;
      resultHash: string;
      changedFiles: string[];
    }
  | {
      applied: false;
      rejected: boolean;
      message: string;
      originalHash: string | null;
    };

export type ContractValidationOutput = {
  status: ValidationRunStatus;
  summary: string;
  report: Record<string, unknown>;
};

export type PostRepairScanOutput = {
  resolved: boolean;
  summary: string;
};

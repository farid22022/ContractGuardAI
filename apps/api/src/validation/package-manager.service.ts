import { Injectable } from '@nestjs/common';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { join } from 'path';
import {
  DockerCommand,
  PackageManagerName,
  ProjectDetection,
  ValidationCommandKind
} from './validation.types';
import { ValidationStage } from '@prisma/client';

const scriptByKind: Partial<Record<ValidationCommandKind, string>> = {
  TYPECHECK: 'typecheck',
  LINT: 'lint',
  TEST: 'test',
  BUILD: 'build',
  PACT_TEST: 'pact:test'
};

@Injectable()
export class PackageManagerService {
  async detect(rootPath: string): Promise<ProjectDetection> {
    const packageJsonPath = join(rootPath, 'package.json');
    const packageJson = existsSync(packageJsonPath)
      ? JSON.parse(await readFile(packageJsonPath, 'utf8')) as Record<string, unknown>
      : {};
    const scripts = readRecord(packageJson.scripts);
    const dependencies = new Set(Object.keys(readRecord(packageJson.dependencies)));
    const devDependencies = new Set(Object.keys(readRecord(packageJson.devDependencies)));
    const allDependencies = new Set([...dependencies, ...devDependencies]);

    return {
      rootPath,
      packageManager: detectPackageManager(rootPath),
      scripts,
      dependencies,
      devDependencies,
      hasPact: allDependencies.has('@pact-foundation/pact') || allDependencies.has('@pact-foundation/pact-node'),
      hasTypescript: allDependencies.has('typescript')
    };
  }

  commandFor(kind: ValidationCommandKind, project: ProjectDetection, timeoutMs: number): DockerCommand | null {
    if (kind === 'INSTALL') {
      return {
        kind,
        stage: ValidationStage.INSTALL,
        command: project.packageManager,
        args: installArgs(project.packageManager, existsSync(join(project.rootPath, 'package-lock.json'))),
        display: `${project.packageManager} install --ignore-scripts`,
        timeoutMs,
        network: 'install'
      };
    }

    if (kind === 'CONTRACT_TEST') {
      return {
        kind,
        stage: ValidationStage.CONTRACT_TEST,
        command: 'node',
        args: ['.contractguard/generated-tests/openapi-contract-check.cjs'],
        display: 'node .contractguard/generated-tests/openapi-contract-check.cjs',
        timeoutMs,
        network: 'none'
      };
    }

    const script = scriptByKind[kind];
    if (!script || !project.scripts[script]) {
      if (kind === 'TYPECHECK' && project.hasTypescript) {
        return {
          kind,
          stage: ValidationStage.TYPECHECK,
          command: project.packageManager,
          args: execArgs(project.packageManager, ['tsc', '--noEmit']),
          display: `${project.packageManager} exec tsc --noEmit`,
          timeoutMs,
          network: 'none'
        };
      }
      return null;
    }

    return {
      kind,
      stage: stageForKind(kind),
      command: project.packageManager,
      args: runArgs(project.packageManager, script),
      display: `${project.packageManager} run ${script}`,
      timeoutMs,
      network: 'none'
    };
  }
}

function detectPackageManager(rootPath: string): PackageManagerName {
  if (existsSync(join(rootPath, 'pnpm-lock.yaml'))) {
    return 'pnpm';
  }
  if (existsSync(join(rootPath, 'package-lock.json'))) {
    return 'npm';
  }
  if (existsSync(join(rootPath, 'yarn.lock'))) {
    return 'yarn';
  }
  if (existsSync(join(rootPath, 'bun.lock')) || existsSync(join(rootPath, 'bun.lockb'))) {
    return 'bun';
  }
  return 'npm';
}

function installArgs(packageManager: PackageManagerName, hasPackageLock: boolean) {
  if (packageManager === 'pnpm') {
    return ['install', '--ignore-scripts', '--frozen-lockfile'];
  }
  if (packageManager === 'npm') {
    return hasPackageLock ? ['ci', '--ignore-scripts'] : ['install', '--ignore-scripts'];
  }
  if (packageManager === 'yarn') {
    return ['install', '--ignore-scripts', '--frozen-lockfile'];
  }
  return ['install', '--ignore-scripts'];
}

function runArgs(packageManager: PackageManagerName, script: string) {
  if (packageManager === 'npm') {
    return ['run', script];
  }
  return ['run', script];
}

function execArgs(packageManager: PackageManagerName, args: string[]) {
  if (packageManager === 'npm') {
    return ['exec', '--', ...args];
  }
  return ['exec', ...args];
}

function stageForKind(kind: ValidationCommandKind) {
  if (kind === 'TYPECHECK') {
    return ValidationStage.TYPECHECK;
  }
  if (kind === 'LINT') {
    return ValidationStage.LINT;
  }
  if (kind === 'TEST') {
    return ValidationStage.TEST;
  }
  if (kind === 'BUILD') {
    return ValidationStage.BUILD;
  }
  if (kind === 'PACT_TEST') {
    return ValidationStage.PACT_TEST;
  }
  return ValidationStage.INSTALL;
}

function readRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') {
      result[key] = item;
    }
  }
  return result;
}

import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'crypto';
import { existsSync } from 'fs';
import { cp, mkdir, readFile, rm, stat } from 'fs/promises';
import { basename, join, relative, resolve, sep } from 'path';
import { ValidationWorkspace } from './validation.types';

const excludedDirectories = new Set([
  '.git',
  'node_modules',
  '.next',
  'dist',
  'build',
  'coverage',
  '.cache',
  '.turbo'
]);

@Injectable()
export class RepairWorkspaceService {
  constructor(private readonly config: ConfigService) {}

  async create(sourceRoot: string, repairRunId: string): Promise<ValidationWorkspace> {
    const resolvedSource = resolve(sourceRoot);
    if (!existsSync(resolvedSource)) {
      throw new BadRequestException({
        code: 'CONSUMER_SOURCE_NOT_FOUND',
        message: 'Consumer source path does not exist.'
      });
    }

    const root = resolve(
      this.config.get<string>('VALIDATION_WORKSPACE_ROOT') ??
        join(process.cwd(), '.contractguard-workspaces')
    );
    await mkdir(root, { recursive: true });

    const id = `repair-run-${repairRunId.slice(0, 8)}-${randomUUID().slice(0, 8)}`;
    const workspaceRoot = resolve(root, id);
    const originalPath = resolve(workspaceRoot, 'original');
    const repairPath = resolve(workspaceRoot, 'repair');
    const logsPath = resolve(workspaceRoot, 'logs');
    await mkdir(workspaceRoot, { recursive: true });
    await mkdir(logsPath, { recursive: true });

    await cp(resolvedSource, originalPath, {
      recursive: true,
      filter: (source) => this.shouldCopy(resolvedSource, source)
    });
    await cp(resolvedSource, repairPath, {
      recursive: true,
      filter: (source) => this.shouldCopy(resolvedSource, source)
    });

    return {
      id,
      rootPath: workspaceRoot,
      originalPath,
      repairPath,
      logsPath
    };
  }

  async cleanup(workspace: ValidationWorkspace | null) {
    if (!workspace) {
      return;
    }
    const root = resolve(
      this.config.get<string>('VALIDATION_WORKSPACE_ROOT') ??
        join(process.cwd(), '.contractguard-workspaces')
    );
    const target = resolve(workspace.rootPath);
    if (target === root || !isInside(root, target)) {
      return;
    }
    await rm(target, { recursive: true, force: true });
  }

  async hashSource(rootPath: string, relativeFilePath: string) {
    const target = resolve(rootPath, relativeFilePath);
    if (!isInside(rootPath, target) || !existsSync(target)) {
      return null;
    }
    const info = await stat(target);
    if (info.size > 2_000_000) {
      return null;
    }
    return createHash('sha256').update(await readFile(target, 'utf8')).digest('hex');
  }

  private shouldCopy(rootPath: string, sourcePath: string) {
    const relativePath = relative(rootPath, sourcePath);
    if (!relativePath) {
      return true;
    }
    const segments = relativePath.split(/[\\/]+/);
    if (segments.some((segment) => excludedDirectories.has(segment))) {
      return false;
    }
    return !isSecretLikePath(relativePath) && basename(relativePath).toLowerCase() !== 'dockerfile';
  }
}

export function isSecretLikePath(value: string) {
  const lower = value.replaceAll('\\', '/').toLowerCase();
  const name = basename(lower);
  return (
    name === '.env' ||
    name.startsWith('.env.') ||
    name.endsWith('.pem') ||
    name.endsWith('.key') ||
    lower.includes('/credentials') ||
    lower.includes('/secrets') ||
    lower.includes('service-account') ||
    lower.includes('docker-compose')
  );
}

export function isInside(rootPath: string, targetPath: string) {
  const root = resolve(rootPath);
  const target = resolve(targetPath);
  return target === root || target.startsWith(root.endsWith(sep) ? root : `${root}${sep}`);
}

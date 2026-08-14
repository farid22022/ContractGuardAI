import { BadRequestException, Injectable } from '@nestjs/common';
import { ScanFileStatus, SourceLanguage } from '@prisma/client';
import { constants } from 'fs';
import { access, readdir, stat } from 'fs/promises';
import path from 'path';
import { SourceFileCandidate } from '../scanner.types';

const DEFAULT_MAX_FILE_SIZE = 2 * 1024 * 1024;
const SOURCE_EXTENSIONS = new Map<string, SourceLanguage>([
  ['.js', 'JAVASCRIPT'],
  ['.mjs', 'JAVASCRIPT'],
  ['.cjs', 'JAVASCRIPT'],
  ['.jsx', 'JSX'],
  ['.ts', 'TYPESCRIPT'],
  ['.tsx', 'TSX']
]);
const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  'coverage',
  'out',
  '.cache',
  '.vite',
  'turbo',
  'storybook-static'
]);

@Injectable()
export class FileDiscoveryService {
  async verifyLocalRoot(rootPath: string) {
    const resolvedRoot = path.resolve(rootPath);
    await access(resolvedRoot, constants.R_OK);
    const info = await stat(resolvedRoot);
    if (!info.isDirectory()) {
      throw new BadRequestException({
        code: 'INVALID_SCAN_ROOT',
        message: 'Consumer local path must be a readable directory.'
      });
    }

    this.assertAllowedRoot(resolvedRoot);
    return resolvedRoot;
  }

  async discover(
    rootPath: string,
    maxFileSize = configuredMaxFileSize(),
    maxFiles = configuredMaxFiles()
  ): Promise<SourceFileCandidate[]> {
    const resolvedRoot = path.resolve(rootPath);
    const files: SourceFileCandidate[] = [];
    await this.walk(resolvedRoot, resolvedRoot, files, maxFileSize, maxFiles);
    return files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  }

  private async walk(
    rootPath: string,
    currentPath: string,
    files: SourceFileCandidate[],
    maxFileSize: number,
    maxFiles: number
  ) {
    const entries = await readdir(currentPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!IGNORED_DIRECTORIES.has(entry.name)) {
          await this.walk(rootPath, path.join(currentPath, entry.name), files, maxFileSize, maxFiles);
        }
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const extension = path.extname(entry.name).toLowerCase();
      const language = SOURCE_EXTENSIONS.get(extension);
      if (!language || entry.name.endsWith('.min.js') || entry.name.endsWith('.d.ts')) {
        continue;
      }

      if (files.length >= maxFiles) {
        throw new BadRequestException({
          code: 'SCAN_FILE_LIMIT_EXCEEDED',
          message: 'Source scan exceeds the configured file limit.'
        });
      }

      const absolutePath = path.join(currentPath, entry.name);
      const info = await stat(absolutePath);
      const relativePath = normalizeRelativePath(path.relative(rootPath, absolutePath));
      files.push({
        absolutePath,
        relativePath,
        language,
        size: info.size,
        status: info.size > maxFileSize ? ScanFileStatus.SKIPPED : ScanFileStatus.SCANNED,
        errorMessage: info.size > maxFileSize ? 'FILE_TOO_LARGE' : undefined
      });
    }
  }

  private assertAllowedRoot(resolvedRoot: string) {
    const configured = process.env.SCANNER_ALLOWED_ROOTS?.split(';')
      .flatMap((item) => item.split(','))
      .map((item) => item.trim())
      .filter(Boolean) ?? [];

    if (configured.length === 0) {
      return;
    }

    const allowed = configured.map((item) => path.resolve(item).toLowerCase());
    const candidate = resolvedRoot.toLowerCase();
    const matches = allowed.some((root) => candidate === root || candidate.startsWith(`${root}${path.sep}`));
    if (!matches) {
      throw new BadRequestException({
        code: 'SCAN_ROOT_NOT_ALLOWED',
        message: 'Consumer local path is outside SCANNER_ALLOWED_ROOTS.'
      });
    }
  }
}

export function normalizeRelativePath(value: string) {
  return value.split(path.sep).join('/');
}

function configuredMaxFileSize() {
  const value = Number(process.env.SCANNER_MAX_FILE_SIZE_BYTES);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_MAX_FILE_SIZE;
}

function configuredMaxFiles() {
  const value = Number(process.env.SCANNER_MAX_FILES);
  return Number.isFinite(value) && value > 0 ? value : 5000;
}

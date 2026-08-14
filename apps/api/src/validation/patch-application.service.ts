import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PatchApplicationStatus, RepairProposalStatus } from '@prisma/client';
import { createHash } from 'crypto';
import { existsSync } from 'fs';
import { readFile, writeFile } from 'fs/promises';
import { basename, extname, isAbsolute, normalize, resolve, sep } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { isInside, isSecretLikePath, RepairWorkspaceService } from './repair-workspace.service';
import { PatchApplyResult, PatchFile, ValidationWorkspace } from './validation.types';

const allowedPatchExtensions = new Set(['.ts', '.tsx', '.js', '.jsx']);
const deniedSegments = new Set(['node_modules', '.git']);

@Injectable()
export class PatchApplicationService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly workspace: RepairWorkspaceService
  ) {}

  async apply(input: {
    repairRunId: string;
    proposal: {
      id: string;
      status: RepairProposalStatus;
      originalFilePath: string;
      originalCodeHash: string;
      diff: string;
      impact: {
        scan?: { rootPath: string | null } | null;
        consumer?: { localPath: string | null } | null;
      };
    };
    workspace: ValidationWorkspace;
  }): Promise<PatchApplyResult> {
    const existing = await this.prisma.patchApplication.upsert({
      where: { repairRunId: input.repairRunId },
      update: { status: PatchApplicationStatus.PENDING, errorMessage: null },
      create: {
        repairRunId: input.repairRunId,
        repairProposalId: input.proposal.id,
        status: PatchApplicationStatus.PENDING
      }
    });

    if (input.proposal.status !== RepairProposalStatus.APPROVED) {
      return this.reject(existing.id, 'Only approved repair proposals can be validated.', null);
    }

    const sourceRoot = input.proposal.impact.scan?.rootPath ?? input.proposal.impact.consumer?.localPath ?? null;
    if (!sourceRoot) {
      return this.reject(existing.id, 'Consumer source root is unavailable.', null);
    }

    const originalHash = await this.workspace.hashSource(sourceRoot, input.proposal.originalFilePath);
    if (originalHash !== input.proposal.originalCodeHash) {
      await this.prisma.repairProposal.update({
        where: { id: input.proposal.id },
        data: { status: RepairProposalStatus.STALE }
      });
      return this.reject(
        existing.id,
        'The source code changed after this repair proposal was generated.',
        originalHash
      );
    }

    const files = parsePatchFiles(input.proposal.diff, input.proposal.originalFilePath);
    const maxFiles = readInteger(
      this.config.get<string>('MAX_PATCH_FILES') ?? this.config.get<string>('AI_MAX_PATCH_FILES'),
      3
    );
    const maxLines = readInteger(
      this.config.get<string>('MAX_PATCH_LINES') ?? this.config.get<string>('AI_MAX_PATCH_LINES'),
      100
    );

    if (files.length === 0) {
      return this.reject(existing.id, 'Patch is empty.', originalHash);
    }
    if (files.length > maxFiles) {
      return this.reject(existing.id, 'The proposed patch changes too many files.', originalHash);
    }

    let linesAdded = 0;
    let linesRemoved = 0;
    const changedFiles: string[] = [];
    const resultHashes: string[] = [];

    for (const file of files) {
      const normalizedPath = normalizePath(file.path);
      const pathValidation = validatePatchPath(normalizedPath);
      if (!pathValidation.valid) {
        return this.reject(existing.id, pathValidation.message, originalHash);
      }
      if (normalizedPath !== normalizePath(input.proposal.originalFilePath)) {
        return this.reject(existing.id, 'Patch targets a file outside the approved impact context.', originalHash);
      }

      const targetPath = resolve(input.workspace.repairPath, normalizedPath);
      if (!isInside(input.workspace.repairPath, targetPath) || !existsSync(targetPath)) {
        return this.reject(existing.id, 'Patch target is outside the repair workspace or does not exist.', originalHash);
      }

      const diffValidation = validateDiffHeaders(file.diff, normalizedPath);
      if (!diffValidation.valid) {
        return this.reject(existing.id, diffValidation.message, originalHash);
      }

      linesAdded += countAddedLines(file.diff);
      linesRemoved += countRemovedLines(file.diff);
      if (linesAdded + linesRemoved > maxLines) {
        return this.reject(existing.id, 'The proposed patch is larger than the configured limit.', originalHash);
      }

      const source = await readFile(targetPath, 'utf8');
      const applied = applyUnifiedDiff(source, file.diff);
      if (!applied.valid) {
        return this.reject(existing.id, applied.message, originalHash);
      }
      await writeFile(targetPath, applied.proposedCode, 'utf8');
      changedFiles.push(normalizedPath);
      resultHashes.push(sha256(applied.proposedCode));
    }

      const resultHash = sha256(resultHashes.join(':'));
    const patchHash = sha256(input.proposal.diff);
    await this.prisma.patchApplication.update({
      where: { id: existing.id },
      data: {
        status: PatchApplicationStatus.APPLIED,
        filesChanged: changedFiles.length,
        linesAdded,
        linesRemoved,
        originalHash,
        resultHash,
        patchHash
      }
    });

    return {
      applied: true,
      filesChanged: changedFiles.length,
      linesAdded,
      linesRemoved,
      originalHash,
      resultHash,
      changedFiles
    };
  }

  private async reject(
    id: string,
    message: string,
    originalHash: string | null
  ): Promise<PatchApplyResult> {
    await this.prisma.patchApplication.update({
      where: { id },
      data: {
        status: PatchApplicationStatus.REJECTED,
        errorMessage: message,
        originalHash
      }
    });
    return {
      applied: false,
      rejected: true,
      message,
      originalHash
    };
  }
}

export function parsePatchFiles(diff: string, fallbackPath: string): PatchFile[] {
  const lines = diff.split(/\r?\n/);
  const starts: number[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index]?.startsWith('--- ')) {
      starts.push(index);
    }
  }

  if (starts.length === 0) {
    return [{ path: fallbackPath, diff }];
  }

  return starts.map((start, index) => {
    const end = starts[index + 1] ?? lines.length;
    const fileDiff = lines.slice(start, end).join('\n');
    const plus = lines.slice(start, end).find((line) => line.startsWith('+++ '));
    const path = plus ? normalizePath(plus.slice(4).trim().replace(/^[ab]\//, '')) : fallbackPath;
    return { path, diff: fileDiff };
  });
}

function validatePatchPath(path: string): { valid: true } | { valid: false; message: string } {
  if (!path || isAbsolute(path)) {
    return { valid: false, message: 'Patch path must be relative.' };
  }
  const normalized = normalize(path);
  if (normalized.startsWith('..') || normalized.includes(`..${sep}`)) {
    return { valid: false, message: 'Patch path cannot use path traversal.' };
  }
  const segments = normalized.split(/[\\/]+/);
  if (segments.some((segment) => deniedSegments.has(segment))) {
    return { valid: false, message: 'Patch path targets an excluded directory.' };
  }
  if (isSecretLikePath(normalized) || basename(normalized).toLowerCase() === 'dockerfile') {
    return { valid: false, message: 'Patch path targets a protected file.' };
  }
  if (!allowedPatchExtensions.has(extname(normalized).toLowerCase())) {
    return { valid: false, message: 'Patch path uses an unsupported file type.' };
  }
  return { valid: true };
}

function validateDiffHeaders(diff: string, expectedPath: string):
  | { valid: true }
  | { valid: false; message: string } {
  if (!diff.includes('--- ') || !diff.includes('+++ ') || !diff.includes('@@')) {
    return { valid: false, message: 'Patch is not a unified diff.' };
  }

  const headerPaths = diff
    .split(/\r?\n/)
    .filter((line) => line.startsWith('--- ') || line.startsWith('+++ '))
    .map((line) => normalizePath(line.slice(4).trim().replace(/^[ab]\//, '')));

  if (headerPaths.length < 2) {
    return { valid: false, message: 'Patch is missing file headers.' };
  }

  if (headerPaths.some((path) => path !== expectedPath && path !== '/dev/null')) {
    return { valid: false, message: 'Patch headers do not match the approved file.' };
  }

  return { valid: true };
}

export function applyUnifiedDiff(source: string, diff: string) {
  const sourceLines = source.split(/\r?\n/);
  const proposedLines = [...sourceLines];
  const diffLines = diff.split(/\r?\n/);
  let searchStart = 0;

  for (let index = 0; index < diffLines.length; index += 1) {
    const line = diffLines[index];
    if (!line?.startsWith('@@')) {
      continue;
    }

    const removed: string[] = [];
    const added: string[] = [];
    for (index += 1; index < diffLines.length; index += 1) {
      const hunkLine = diffLines[index];
      if (hunkLine?.startsWith('@@')) {
        index -= 1;
        break;
      }
      if (!hunkLine || hunkLine.startsWith('---') || hunkLine.startsWith('+++') || hunkLine === '\\ No newline at end of file') {
        continue;
      }
      if (hunkLine.startsWith('-')) {
        removed.push(hunkLine.slice(1));
      } else if (hunkLine.startsWith('+')) {
        added.push(hunkLine.slice(1));
      }
    }

    if (removed.length === 0) {
      return {
        valid: false as const,
        message: 'Patch does not reference original code.'
      };
    }

    const match = findLineSequence(proposedLines, removed, searchStart);
    if (match < 0) {
      return {
        valid: false as const,
        message: 'Patch original context does not match current source.'
      };
    }
    proposedLines.splice(match, removed.length, ...added);
    searchStart = match + added.length;
  }

  return {
    valid: true as const,
    proposedCode: proposedLines.join('\n')
  };
}

function findLineSequence(sourceLines: string[], expectedLines: string[], start: number) {
  for (let index = start; index <= sourceLines.length - expectedLines.length; index += 1) {
    const exact = expectedLines.every((line, offset) => sourceLines[index + offset] === line);
    if (exact) {
      return index;
    }
    const trimmed = expectedLines.every(
      (line, offset) => sourceLines[index + offset]?.trim() === line.trim()
    );
    if (trimmed) {
      return index;
    }
  }
  return -1;
}

function countAddedLines(diff: string) {
  return diff.split(/\r?\n/).filter((line) => line.startsWith('+') && !line.startsWith('+++')).length;
}

function countRemovedLines(diff: string) {
  return diff.split(/\r?\n/).filter((line) => line.startsWith('-') && !line.startsWith('---')).length;
}

function normalizePath(value: string) {
  return normalize(value.replaceAll('\\', '/')).replaceAll('\\', '/');
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

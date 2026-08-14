import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { extname, isAbsolute, normalize, resolve, sep } from 'path';
import { SecretScannerService } from '../../common/security/secret-scanner.service';
import { AgentContext } from '../ai.types';
import { PatchProposalOutput } from './ai-output-validator';

type PatchValidationResult = {
  valid: boolean;
  risk: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'PROPOSED' | 'INVALID';
  message: string;
  diff: string;
  proposedCode: string;
  changedLines: number;
};

const allowedPatchExtensions = new Set(['.ts', '.tsx', '.js', '.jsx']);
const deniedSegments = new Set(['node_modules', '.git']);

@Injectable()
export class PatchValidatorService {
  constructor(
    private readonly config: ConfigService,
    private readonly secrets: SecretScannerService
  ) {}

  validate(context: AgentContext, proposal: PatchProposalOutput): PatchValidationResult {
    const maxFiles = readInteger(this.config.get<string>('AI_MAX_PATCH_FILES'), 3);
    const maxLines = readInteger(this.config.get<string>('AI_MAX_PATCH_LINES'), 100);
    const combinedDiff = proposal.files.map((file) => file.diff.trim()).join('\n');
    if (this.secrets.hasSecrets(combinedDiff)) {
      return invalid('Potential secret detected in proposed patch.', combinedDiff, context.code.originalCode);
    }

    if (!context.code.sourceAvailable || !context.code.rootPath || !context.code.absolutePath) {
      return invalid('Source file is unavailable for patch validation.', combinedDiff, context.code.originalCode);
    }

    if (proposal.files.length > maxFiles) {
      return invalid('The proposed patch changes too many files.', combinedDiff, context.code.originalCode);
    }

    let changedLines = 0;
    let proposedCode = context.code.originalCode;
    for (const file of proposal.files) {
      const normalizedPath = normalizePath(file.path);
      const pathValidation = validateRelativePath(normalizedPath);
      if (!pathValidation.valid) {
        return invalid(pathValidation.message, combinedDiff, context.code.originalCode);
      }

      if (normalizedPath !== normalizePath(context.code.filePath)) {
        return invalid(
          'Patch targets a file outside the supplied impact context.',
          combinedDiff,
          context.code.originalCode
        );
      }

      const targetPath = resolve(context.code.rootPath, normalizedPath);
      if (!isInside(context.code.rootPath, targetPath)) {
        return invalid('Patch path escapes the consumer root.', combinedDiff, context.code.originalCode);
      }

      const diffValidation = validateDiffHeaders(file.diff, normalizedPath);
      if (!diffValidation.valid) {
        return invalid(diffValidation.message, combinedDiff, context.code.originalCode);
      }

      const changed = countChangedLines(file.diff);
      changedLines += changed;
      if (changedLines > maxLines) {
        return invalid('The proposed patch is larger than the configured limit.', combinedDiff, context.code.originalCode);
      }

      const applied = applyUnifiedDiff(proposedCode, file.diff);
      if (!applied.valid) {
        return invalid(applied.message, combinedDiff, context.code.originalCode);
      }
      if (this.secrets.hasSecrets(applied.proposedCode)) {
        return invalid('Potential secret detected in proposed code.', combinedDiff, context.code.originalCode);
      }
      proposedCode = applied.proposedCode;
    }

    return {
      valid: true,
      risk: proposal.risk,
      status: 'PROPOSED',
      message: 'Patch proposal has not been executed or validated yet.',
      diff: combinedDiff,
      proposedCode,
      changedLines
    };
  }
}

function invalid(message: string, diff: string, originalCode: string): PatchValidationResult {
  return {
    valid: false,
    risk: 'HIGH',
    status: 'INVALID',
    message,
    diff,
    proposedCode: originalCode,
    changedLines: countChangedLines(diff)
  };
}

function validateRelativePath(path: string): { valid: true } | { valid: false; message: string } {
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

  const lower = normalized.toLowerCase();
  if (
    lower.endsWith('.env') ||
    lower.includes('.env.') ||
    lower.endsWith('.pem') ||
    lower.endsWith('.key') ||
    lower.includes('credentials') ||
    lower.includes('secrets') ||
    lower.includes('service-account')
  ) {
    return { valid: false, message: 'Patch path targets a secret or credential-like file.' };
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
    return { valid: false, message: 'Patch headers do not match the proposed file.' };
  }

  return { valid: true };
}

function countChangedLines(diff: string) {
  return diff
    .split(/\r?\n/)
    .filter((line) =>
      (line.startsWith('+') && !line.startsWith('+++')) ||
      (line.startsWith('-') && !line.startsWith('---'))
    ).length;
}

function applyUnifiedDiff(source: string, diff: string) {
  const sourceLines = source.split(/\r?\n/);
  const proposedLines = [...sourceLines];
  const diffLines = diff.split(/\r?\n/);
  let searchStart = 0;

  for (let index = 0; index < diffLines.length; index++) {
    const line = diffLines[index];
    if (line === undefined) {
      continue;
    }
    if (!line.startsWith('@@')) {
      continue;
    }

    const removed: string[] = [];
    const added: string[] = [];
    for (index += 1; index < diffLines.length; index++) {
      const hunkLine = diffLines[index];
      if (hunkLine === undefined) {
        continue;
      }
      if (hunkLine.startsWith('@@')) {
        index -= 1;
        break;
      }
      if (hunkLine.startsWith('---') || hunkLine.startsWith('+++') || hunkLine === '\\ No newline at end of file') {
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
  for (let index = start; index <= sourceLines.length - expectedLines.length; index++) {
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

function normalizePath(value: string) {
  return normalize(value.replaceAll('\\', '/')).replaceAll('\\', '/');
}

function isInside(rootPath: string, targetPath: string) {
  const root = resolve(rootPath);
  const target = resolve(targetPath);
  return target === root || target.startsWith(root.endsWith(sep) ? root : `${root}${sep}`);
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

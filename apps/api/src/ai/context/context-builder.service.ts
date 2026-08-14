import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { existsSync } from 'fs';
import { readFile, stat } from 'fs/promises';
import { basename, dirname, extname, isAbsolute, join, normalize, parse, resolve, sep } from 'path';
import { createHash } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AgentContext,
  CodeContext,
  ContractContext,
  ProjectProfileContext,
  RelatedFileContext
} from '../ai.types';

const allowedSourceExtensions = new Set(['.ts', '.tsx', '.js', '.jsx']);
const allowedContextExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.json']);
const deniedSegments = new Set(['node_modules', '.git']);

@Injectable()
export class ContextBuilderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService
  ) {}

  async build(ownerId: string, impactId: string): Promise<AgentContext> {
    const impact = await this.prisma.consumerImpact.findFirst({
      where: {
        id: impactId,
        consumer: { project: { ownerId } }
      },
      include: {
        consumer: {
          include: {
            project: { select: { id: true, name: true } },
            projectProfile: true
          }
        },
        scan: { select: { id: true, rootPath: true, sourceType: true, status: true } },
        contractChange: {
          include: {
            contract: { include: { provider: true } },
            oldVersion: { select: { id: true, versionLabel: true } },
            newVersion: { select: { id: true, versionLabel: true } }
          }
        }
      }
    });

    if (!impact) {
      throw new NotFoundException({
        code: 'IMPACT_NOT_FOUND',
        message: 'Consumer impact not found'
      });
    }

    const code = await this.collectCodeContext(
      impact.scan.rootPath ?? impact.consumer.localPath,
      impact.filePath,
      impact.lineNumber,
      impact.snippet
    );
    const profile = await this.detectProfile(impact.consumer, code.rootPath);

    await this.prisma.consumerProjectProfile.upsert({
      where: { consumerId: impact.consumerId },
      update: profile,
      create: {
        consumerId: impact.consumerId,
        ...profile
      }
    });

    return {
      project: impact.consumer.project,
      contract: contractContext(impact.contractChange, impact.propertyPath),
      consumer: {
        id: impact.consumer.id,
        name: impact.consumer.name,
        language: impact.consumer.language,
        framework: impact.consumer.framework,
        localPath: impact.consumer.localPath
      },
      impact: {
        id: impact.id,
        filePath: impact.filePath,
        lineNumber: impact.lineNumber,
        columnNumber: impact.columnNumber,
        usageType: impact.usageType,
        propertyPath: impact.propertyPath,
        endpoint: impact.endpoint,
        httpMethod: impact.httpMethod,
        confidence: impact.confidence,
        message: impact.message,
        snippet: impact.snippet
      },
      code,
      profile
    };
  }

  inputHash(context: AgentContext) {
    return sha256({
      project: context.project,
      contract: context.contract,
      consumer: context.consumer,
      impact: context.impact,
      code: {
        filePath: context.code.filePath,
        startLine: context.code.startLine,
        endLine: context.code.endLine,
        snippet: context.code.snippet,
        relatedFiles: context.code.relatedFiles
      },
      profile: context.profile
    });
  }

  private async collectCodeContext(
    rootPath: string | null,
    filePath: string,
    lineNumber: number,
    storedSnippet: string | null
  ): Promise<CodeContext> {
    const safeRoot = rootPath ? resolve(rootPath) : null;
    const maxContextChars = readInteger(this.config.get<string>('AI_MAX_CONTEXT_CHARS'), 30000);
    const fallbackSnippet = storedSnippet ?? '';

    if (!safeRoot || !isSafeRelativePath(filePath, allowedSourceExtensions)) {
      return {
        filePath,
        absolutePath: null,
        rootPath: safeRoot,
        startLine: lineNumber,
        endLine: lineNumber,
        snippet: trimToLimit(fallbackSnippet, maxContextChars),
        originalCode: fallbackSnippet,
        sourceAvailable: false,
        relatedFiles: [],
        relatedTests: []
      };
    }

    const absolutePath = resolve(safeRoot, filePath);
    if (!isInside(safeRoot, absolutePath) || !existsSync(absolutePath)) {
      return {
        filePath,
        absolutePath,
        rootPath: safeRoot,
        startLine: lineNumber,
        endLine: lineNumber,
        snippet: trimToLimit(fallbackSnippet, maxContextChars),
        originalCode: fallbackSnippet,
        sourceAvailable: false,
        relatedFiles: [],
        relatedTests: []
      };
    }

    const source = await readFile(absolutePath, 'utf8');
    const lines = source.split(/\r?\n/);
    const startLine = Math.max(1, lineNumber - 8);
    const endLine = Math.min(lines.length, lineNumber + 8);
    const snippet = trimToLimit(numberedSnippet(lines, startLine, endLine), maxContextChars);
    const remainingContextChars = Math.max(0, maxContextChars - snippet.length);
    const relatedFiles = await this.findRelatedSourceFiles(safeRoot, filePath, source);
    const relatedTests = await this.findRelatedTests(safeRoot, filePath);

    return {
      filePath,
      absolutePath,
      rootPath: safeRoot,
      startLine,
      endLine,
      snippet,
      originalCode: source,
      sourceAvailable: true,
      relatedFiles: trimRelatedFiles(relatedFiles, Math.floor(remainingContextChars * 0.6)),
      relatedTests: trimRelatedFiles(relatedTests, Math.floor(remainingContextChars * 0.4))
    };
  }

  private async detectProfile(
    consumer: {
      id: string;
      language: string;
      framework: string | null;
      packageManager: string;
      projectProfile: {
        language: string;
        framework: string | null;
        apiClient: string | null;
        testFramework: string | null;
        packageManager: string;
      } | null;
    },
    rootPath: string | null
  ): Promise<ProjectProfileContext> {
    const packageJson = rootPath ? await this.readPackageJson(rootPath) : null;
    const dependencies = packageJson ? packageDependencies(packageJson) : new Set<string>();

    const framework =
      consumer.framework ??
      consumer.projectProfile?.framework ??
      firstPresent([
        dependencies.has('next') ? 'Next.js' : null,
        dependencies.has('react') ? 'React' : null,
        dependencies.has('vite') ? 'Vite' : null
      ]);
    const testFramework = firstPresent([
      consumer.projectProfile?.testFramework ?? null,
      dependencies.has('vitest') ? 'Vitest' : null,
      dependencies.has('jest') ? 'Jest' : null,
      dependencies.has('@playwright/test') || dependencies.has('playwright') ? 'Playwright' : null,
      dependencies.has('mocha') ? 'Mocha' : null,
      dependencies.has('@testing-library/react') ? 'React Testing Library' : null
    ]);
    const apiClient = firstPresent([
      consumer.projectProfile?.apiClient ?? null,
      dependencies.has('axios') ? 'Axios' : null,
      dependencies.has('swr') ? 'SWR' : null,
      dependencies.has('@tanstack/react-query') ? 'TanStack Query' : null
    ]);

    return {
      language: consumer.projectProfile?.language ?? consumer.language,
      framework,
      apiClient,
      testFramework: testFramework ?? 'UNKNOWN',
      packageManager: consumer.packageManager
    };
  }

  private async readPackageJson(rootPath: string) {
    const packageJsonPath = resolve(rootPath, 'package.json');
    if (!isInside(rootPath, packageJsonPath) || !existsSync(packageJsonPath)) {
      return null;
    }
    try {
      const info = await stat(packageJsonPath);
      if (info.size > 100_000) {
        return null;
      }
      return JSON.parse(await readFile(packageJsonPath, 'utf8')) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  private async findRelatedTests(rootPath: string, filePath: string): Promise<RelatedFileContext[]> {
    const relativeDir = dirname(filePath);
    const parsed = parse(basename(filePath));
    const candidates = [
      `${parsed.name}.test${parsed.ext}`,
      `${parsed.name}.spec${parsed.ext}`,
      `${parsed.name}.test.ts`,
      `${parsed.name}.test.tsx`,
      `${parsed.name}.spec.ts`,
      `${parsed.name}.spec.tsx`,
      `${parsed.name}.test.js`,
      `${parsed.name}.spec.js`
    ].map((name) => normalize(join(relativeDir, name)));

    const related: RelatedFileContext[] = [];
    for (const candidate of Array.from(new Set(candidates))) {
      if (related.length >= 3 || !isSafeRelativePath(candidate, allowedContextExtensions)) {
        continue;
      }
      const absolutePath = resolve(rootPath, candidate);
      if (!isInside(rootPath, absolutePath) || !existsSync(absolutePath)) {
        continue;
      }
      try {
        const info = await stat(absolutePath);
        if (info.size > 20_000) {
          continue;
        }
        related.push({
          filePath: candidate.replaceAll('\\', '/'),
          snippet: await readFile(absolutePath, 'utf8')
        });
      } catch {
        continue;
      }
    }

    return related;
  }

  private async findRelatedSourceFiles(
    rootPath: string,
    filePath: string,
    source: string
  ): Promise<RelatedFileContext[]> {
    const related: RelatedFileContext[] = [];
    for (const candidate of importCandidates(filePath, source)) {
      if (related.length >= 3 || candidate === normalize(filePath) || !isSafeRelativePath(candidate, allowedContextExtensions)) {
        continue;
      }

      const absolutePath = resolve(rootPath, candidate);
      if (!isInside(rootPath, absolutePath) || !existsSync(absolutePath)) {
        continue;
      }

      try {
        const info = await stat(absolutePath);
        if (info.size > 20_000) {
          continue;
        }
        related.push({
          filePath: candidate.replaceAll('\\', '/'),
          snippet: await readFile(absolutePath, 'utf8')
        });
      } catch {
        continue;
      }
    }

    return related;
  }
}

function contractContext(
  change: {
    method: string | null;
    path: string | null;
    changeType: string;
    category: string;
    severity: string;
    breaking: boolean;
    summary: string;
    description: string;
    oldValue: Prisma.JsonValue | null;
    newValue: Prisma.JsonValue | null;
    oldVersion: { versionLabel: string };
    newVersion: { versionLabel: string };
  },
  impactProperty: string | null
): ContractContext {
  return {
    method: change.method,
    path: change.path,
    changeType: change.changeType,
    category: change.category,
    severity: change.severity,
    breaking: change.breaking,
    property: propertyFromChange(change.oldValue, change.newValue) ?? impactProperty,
    summary: change.summary,
    description: change.description,
    oldValue: change.oldValue,
    newValue: change.newValue,
    oldVersion: change.oldVersion.versionLabel,
    newVersion: change.newVersion.versionLabel
  };
}

function propertyFromChange(oldValue: Prisma.JsonValue | null, newValue: Prisma.JsonValue | null) {
  return jsonPropertyName(oldValue) ?? jsonPropertyName(newValue);
}

function jsonPropertyName(value: Prisma.JsonValue | null) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const maybe = value as Record<string, unknown>;
  return typeof maybe.property === 'string'
    ? maybe.property
    : typeof maybe.name === 'string'
      ? maybe.name
      : null;
}

function packageDependencies(packageJson: Record<string, unknown>) {
  const names = new Set<string>();
  for (const key of ['dependencies', 'devDependencies', 'peerDependencies']) {
    const deps = packageJson[key];
    if (deps && typeof deps === 'object' && !Array.isArray(deps)) {
      for (const name of Object.keys(deps)) {
        names.add(name);
      }
    }
  }
  return names;
}

function numberedSnippet(lines: string[], startLine: number, endLine: number) {
  return lines
    .slice(startLine - 1, endLine)
    .map((line, index) => `${startLine + index}: ${line}`)
    .join('\n');
}

function trimToLimit(value: string, limit: number) {
  if (value.length <= limit) {
    return value;
  }
  return value.slice(0, limit);
}

function trimRelatedFiles(files: RelatedFileContext[], limit: number) {
  const trimmed: RelatedFileContext[] = [];
  let used = 0;
  for (const file of files) {
    if (used >= limit) {
      break;
    }
    const remaining = limit - used;
    const snippet = trimToLimit(file.snippet, remaining);
    trimmed.push({ ...file, snippet });
    used += snippet.length;
  }
  return trimmed;
}

function isSafeRelativePath(value: string, allowedExtensions: Set<string>) {
  if (!value || isAbsolute(value)) {
    return false;
  }
  const normalized = normalize(value);
  if (normalized.startsWith('..') || normalized.includes(`..${sep}`)) {
    return false;
  }
  const segments = normalized.split(/[\\/]+/);
  if (segments.some((segment) => deniedSegments.has(segment))) {
    return false;
  }
  const lowerName = basename(normalized).toLowerCase();
  if (
    lowerName === '.env' ||
    lowerName.startsWith('.env.') ||
    lowerName.endsWith('.pem') ||
    lowerName.endsWith('.key') ||
    lowerName.startsWith('credentials.') ||
    lowerName.startsWith('secrets.') ||
    lowerName.startsWith('service-account.')
  ) {
    return false;
  }
  return allowedExtensions.has(extname(normalized).toLowerCase());
}

function isInside(rootPath: string, targetPath: string) {
  const root = resolve(rootPath);
  const target = resolve(targetPath);
  return target === root || target.startsWith(root.endsWith(sep) ? root : `${root}${sep}`);
}

function firstPresent(values: Array<string | null>) {
  return values.find((value): value is string => Boolean(value)) ?? null;
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function importCandidates(filePath: string, source: string) {
  const currentDir = dirname(filePath);
  const extensions = ['.ts', '.tsx', '.js', '.jsx', '.json'];
  const candidates: string[] = [];
  const pattern = /(?:import\s+(?:type\s+)?(?:[^'"]+?\s+from\s*)?|export\s+(?:type\s+)?[^'"]+?\s+from\s*|require\()\s*['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(source)) !== null) {
    const specifier = match[1];
    if (!specifier?.startsWith('.')) {
      continue;
    }

    const base = normalize(join(currentDir, specifier));
    if (extname(base)) {
      candidates.push(base);
      continue;
    }

    for (const extension of extensions) {
      candidates.push(`${base}${extension}`);
      candidates.push(normalize(join(base, `index${extension}`)));
    }
  }

  return Array.from(new Set(candidates));
}

function sha256(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

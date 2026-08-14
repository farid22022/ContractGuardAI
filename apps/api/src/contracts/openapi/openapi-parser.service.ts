import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { load as loadYaml } from 'js-yaml';
import { SpecificationFormat } from '@prisma/client';

export type OpenApiValidationError = {
  path: string;
  message: string;
};

export type OpenApiValidationResult = {
  valid: boolean;
  openapiVersion?: string;
  format?: 'json' | 'yaml';
  title?: string;
  endpointCount?: number;
  schemaCount?: number;
  errors: OpenApiValidationError[];
  warnings: string[];
};

export type ParsedOpenApiSpecification = {
  document: Record<string, unknown>;
  normalized: Record<string, unknown>;
  normalizedJson: string;
  contentHash: string;
  format: SpecificationFormat;
  openapiVersion: string;
  title: string;
  endpointCount: number;
  schemaCount: number;
  warnings: string[];
};

const MAX_SPEC_SIZE_BYTES = 10 * 1024 * 1024;

@Injectable()
export class OpenApiParserService {
  validate(specification: string, fileName?: string): OpenApiValidationResult {
    try {
      const parsed = this.parse(specification, fileName);
      return {
        valid: true,
        openapiVersion: parsed.openapiVersion,
        format: parsed.format === SpecificationFormat.JSON ? 'json' : 'yaml',
        title: parsed.title,
        endpointCount: parsed.endpointCount,
        schemaCount: parsed.schemaCount,
        errors: [],
        warnings: parsed.warnings
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        const response = error.getResponse() as {
          code?: string;
          details?: OpenApiValidationError[];
          message?: string;
        };
        return {
          valid: false,
          errors: response.details ?? [
            { path: '$', message: response.message ?? 'The OpenAPI specification is invalid.' }
          ],
          warnings: []
        };
      }

      return {
        valid: false,
        errors: [{ path: '$', message: 'The OpenAPI specification could not be parsed.' }],
        warnings: []
      };
    }
  }

  parse(specification: string, fileName?: string): ParsedOpenApiSpecification {
    this.assertSize(specification);
    const format = this.detectFormat(specification, fileName);
    const document = this.parseByFormat(specification, format);
    const errors = this.validateDocument(document);

    if (errors.length > 0) {
      const unsupported = errors.find((error) => error.message.includes('requires OpenAPI 3.x'));
      throw new BadRequestException({
        code: unsupported ? 'OPENAPI_UNSUPPORTED_VERSION' : 'OPENAPI_INVALID',
        message: unsupported
          ? 'Unsupported OpenAPI version. ContractGuard Phase 2 requires OpenAPI 3.x.'
          : 'The OpenAPI specification is invalid.',
        details: errors
      });
    }

    const typedDocument = document as Record<string, unknown>;
    const normalized = stableNormalize(typedDocument) as Record<string, unknown>;
    const normalizedJson = JSON.stringify(normalized);
    const contentHash = createHash('sha256').update(normalizedJson).digest('hex');

    return {
      document: typedDocument,
      normalized,
      normalizedJson,
      contentHash,
      format,
      openapiVersion: String(typedDocument.openapi),
      title: getNestedString(typedDocument, ['info', 'title']) ?? 'Untitled API',
      endpointCount: countEndpoints(typedDocument),
      schemaCount: countSchemas(typedDocument),
      warnings: []
    };
  }

  private assertSize(specification: string) {
    if (!specification || !specification.trim()) {
      throw new BadRequestException({
        code: 'OPENAPI_INVALID',
        message: 'Specification content is required.',
        details: [{ path: '$', message: 'Specification content is required.' }]
      });
    }

    if (Buffer.byteLength(specification, 'utf8') > MAX_SPEC_SIZE_BYTES) {
      throw new BadRequestException({
        code: 'OPENAPI_INVALID',
        message: 'Specification exceeds the 10 MB Phase 2 upload limit.',
        details: [{ path: '$', message: 'Specification exceeds the 10 MB upload limit.' }]
      });
    }
  }

  private detectFormat(specification: string, fileName?: string): SpecificationFormat {
    const lowerName = fileName?.toLowerCase() ?? '';
    if (lowerName.endsWith('.json')) {
      return SpecificationFormat.JSON;
    }
    if (lowerName.endsWith('.yaml') || lowerName.endsWith('.yml')) {
      return SpecificationFormat.YAML;
    }

    const trimmed = specification.trim();
    return trimmed.startsWith('{') ? SpecificationFormat.JSON : SpecificationFormat.YAML;
  }

  private parseByFormat(specification: string, format: SpecificationFormat): unknown {
    try {
      return format === SpecificationFormat.JSON ? JSON.parse(specification) : loadYaml(specification);
    } catch (error) {
      throw new BadRequestException({
        code: 'OPENAPI_PARSE_ERROR',
        message: 'The specification could not be parsed as JSON or YAML.',
        details: [
          {
            path: '$',
            message: error instanceof Error ? error.message : 'Parse failed.'
          }
        ]
      });
    }
  }

  private validateDocument(document: unknown): OpenApiValidationError[] {
    const errors: OpenApiValidationError[] = [];

    if (!isRecord(document)) {
      return [{ path: '$', message: 'OpenAPI specification must be an object.' }];
    }

    if ('swagger' in document) {
      errors.push({
        path: '$.swagger',
        message: 'Unsupported OpenAPI version. ContractGuard Phase 2 requires OpenAPI 3.x.'
      });
    }

    if (typeof document.openapi !== 'string') {
      errors.push({ path: '$.openapi', message: 'OpenAPI version is required.' });
    } else if (!/^3\.(0|1)\.\d+(-.+)?$/.test(document.openapi)) {
      errors.push({
        path: '$.openapi',
        message: 'Unsupported OpenAPI version. ContractGuard Phase 2 requires OpenAPI 3.x.'
      });
    }

    if (!isRecord(document.info)) {
      errors.push({ path: '$.info', message: 'OpenAPI info object is required.' });
    }

    if (!isRecord(document.paths)) {
      errors.push({ path: '$.paths', message: 'OpenAPI paths object is required.' });
    }

    const externalRefs = findExternalReferences(document);
    for (const ref of externalRefs) {
      errors.push({
        path: ref.path,
        message: `External $ref "${ref.value}" is not supported in Phase 2.`
      });
    }

    return errors;
  }
}

export function stableNormalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => stableNormalize(item));
  }

  if (isRecord(value)) {
    return Object.keys(value)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        const item = value[key];
        if (typeof item !== 'undefined') {
          result[key] = stableNormalize(item);
        }
        return result;
      }, {});
  }

  return value;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getNestedString(value: Record<string, unknown>, path: string[]) {
  let current: unknown = value;
  for (const segment of path) {
    if (!isRecord(current)) {
      return undefined;
    }
    current = current[segment];
  }
  return typeof current === 'string' ? current : undefined;
}

function countEndpoints(document: Record<string, unknown>): number {
  if (!isRecord(document.paths)) {
    return 0;
  }

  const methods = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace']);
  return Object.values(document.paths).reduce<number>((total, pathItem) => {
    if (!isRecord(pathItem)) {
      return total;
    }
    return total + Object.keys(pathItem).filter((key) => methods.has(key.toLowerCase())).length;
  }, 0);
}

function countSchemas(document: Record<string, unknown>) {
  const schemas = isRecord(document.components)
    && isRecord(document.components.schemas)
    ? document.components.schemas
    : {};
  return Object.keys(schemas).length;
}

function findExternalReferences(value: unknown, path = '$'): Array<{ path: string; value: string }> {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => findExternalReferences(item, `${path}[${index}]`));
  }

  if (!isRecord(value)) {
    return [];
  }

  const refs: Array<{ path: string; value: string }> = [];
  const ref = value.$ref;
  if (typeof ref === 'string' && !ref.startsWith('#/')) {
    refs.push({ path: `${path}.$ref`, value: ref });
  }

  for (const [key, item] of Object.entries(value)) {
    if (key !== '$ref') {
      refs.push(...findExternalReferences(item, `${path}.${key}`));
    }
  }

  return refs;
}

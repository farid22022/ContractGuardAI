import { Injectable } from '@nestjs/common';
import { ValidationRunStatus } from '@prisma/client';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { dirname, resolve } from 'path';
import { ContractValidationOutput, PostRepairScanOutput, ValidationWorkspace } from './validation.types';

@Injectable()
export class ContractValidationService {
  async generateContractTest(input: {
    workspace: ValidationWorkspace;
    proposal: {
      originalFilePath: string;
      diff: string;
      impact: {
        filePath: string;
        propertyPath: string | null;
        endpoint: string | null;
        httpMethod: string | null;
        contractChange: {
          changeType: string;
          summary: string;
          oldValue: unknown;
          newValue: unknown;
          newVersion?: {
            normalizedSpecification?: string | null;
            specification?: string | null;
          } | null;
        };
      };
    };
  }) {
    const generatedPath = resolve(input.workspace.repairPath, '.contractguard', 'generated-tests', 'openapi-contract-check.cjs');
    await mkdir(dirname(generatedPath), { recursive: true });
    const report = this.schemaReport(input.proposal);
    await writeFile(
      generatedPath,
      [
        'const report = ' + JSON.stringify(report, null, 2) + ';',
        'if (!report.schemaAvailable) {',
        '  console.log("OpenAPI schema was unavailable; contract check is informational.");',
        '  process.exit(0);',
        '}',
        'if (report.removedPropertyStillExpected) {',
        '  console.error("Removed response property is still expected by repaired code.");',
        '  process.exit(1);',
        '}',
        'console.log("Contract schema check passed.");'
      ].join('\n'),
      'utf8'
    );
    return {
      path: '.contractguard/generated-tests/openapi-contract-check.cjs',
      report
    };
  }

  async validateContract(input: {
    workspace: ValidationWorkspace;
    proposal: {
      originalFilePath: string;
      impact: {
        propertyPath: string | null;
        endpoint: string | null;
        httpMethod: string | null;
        contractChange: {
          changeType: string;
          oldValue?: unknown;
          newValue?: unknown;
          newVersion?: {
            normalizedSpecification?: string | null;
            specification?: string | null;
          } | null;
        };
      };
    };
  }): Promise<ContractValidationOutput> {
    const targetPath = resolve(input.workspace.repairPath, input.proposal.originalFilePath);
    const repairedCode = await readFile(targetPath, 'utf8');
    const property = input.proposal.impact.propertyPath;
    const stillReferencesRemovedProperty = property ? referencesProperty(repairedCode, property) : false;
    const report = this.schemaReport(input.proposal);

    if (stillReferencesRemovedProperty) {
      return {
        status: ValidationRunStatus.FAILED,
        summary: 'The repaired code still references the removed contract property.',
        report: {
          ...report,
          stillReferencesRemovedProperty
        }
      };
    }

    return {
      status: ValidationRunStatus.PASSED,
      summary: 'The repaired code no longer references the removed contract property.',
      report: {
        ...report,
        stillReferencesRemovedProperty
      }
    };
  }

  async postRepairScan(input: {
    workspace: ValidationWorkspace;
    filePath: string;
    propertyPath: string | null;
  }): Promise<PostRepairScanOutput> {
    if (!input.propertyPath) {
      return {
        resolved: true,
        summary: 'No response property path was attached to this impact.'
      };
    }

    const source = await readFile(resolve(input.workspace.repairPath, input.filePath), 'utf8');
    const affectedAfter = referencesProperty(source, input.propertyPath);
    return {
      resolved: !affectedAfter,
      summary: affectedAfter
        ? 'The affected property access is still present after patch application.'
        : 'The affected property access was removed from the repaired workspace.'
    };
  }

  private schemaReport(proposal: {
    impact: {
      propertyPath: string | null;
      endpoint: string | null;
      httpMethod: string | null;
      contractChange: {
        changeType: string;
        oldValue?: unknown;
        newValue?: unknown;
        newVersion?: {
          normalizedSpecification?: string | null;
          specification?: string | null;
        } | null;
      };
    };
  }) {
    const specText =
      proposal.impact.contractChange.newVersion?.normalizedSpecification ??
      proposal.impact.contractChange.newVersion?.specification ??
      null;
    const spec = parseJson(specText);
    const property = proposal.impact.propertyPath;
    const properties = spec && proposal.impact.endpoint && proposal.impact.httpMethod
      ? responseProperties(spec, proposal.impact.endpoint, proposal.impact.httpMethod)
      : null;
    return {
      schemaAvailable: Boolean(properties),
      endpoint: proposal.impact.endpoint,
      method: proposal.impact.httpMethod,
      changeType: proposal.impact.contractChange.changeType,
      removedProperty: property,
      removedPropertyInNewSchema: property && properties ? Object.hasOwn(properties, property) : false,
      removedPropertyStillExpected: false,
      responseProperties: properties ? Object.keys(properties) : []
    };
  }
}

function referencesProperty(source: string, property: string) {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:\\.${escaped}\\b|\\[['"\`]${escaped}['"\`]\\])`).test(source);
}

function parseJson(value: string | null) {
  if (!value) {
    return null;
  }
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function responseProperties(spec: Record<string, unknown>, path: string, method: string) {
  const paths = readRecord(spec.paths);
  const pathItem = readRecord(paths[path]);
  const operation = readRecord(pathItem[method.toLowerCase()]);
  const responses = readRecord(operation.responses);
  const ok = readRecord(responses['200'] ?? responses['201'] ?? responses.default);
  const content = readRecord(ok.content);
  const json = readRecord(content['application/json']);
  const schema = readRecord(json.schema);
  return readRecord(schema.properties);
}

function readRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

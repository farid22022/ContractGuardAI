import {
  ApiUsageType,
  ContractChange,
  ContractChangeType,
  ImpactConfidence,
  Prisma
} from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { DetectedApiUsage } from '../scanner.types';
import { ContractMatcher } from './contract-matcher';

export type ImpactCandidate = {
  consumerId: string;
  contractChangeId: string;
  scanId: string;
  filePath: string;
  lineNumber: number;
  columnNumber: number;
  symbol?: string;
  usageType: ApiUsageType;
  propertyPath?: string;
  endpoint: string | null;
  httpMethod: string | null;
  confidence: ImpactConfidence;
  message: string;
  snippet?: string;
};

@Injectable()
export class ImpactAnalyzer {
  constructor(private readonly matcher: ContractMatcher) {}

  analyze(input: {
    consumerId: string;
    scanId: string;
    changes: ContractChange[];
    usages: DetectedApiUsage[];
  }) {
    const candidates: ImpactCandidate[] = [];
    const seen = new Set<string>();
    const breakingChanges = input.changes.filter((change) => change.breaking);

    for (const change of breakingChanges) {
      for (const usage of input.usages) {
        const candidate = this.matchUsage(input.consumerId, input.scanId, change, usage);
        if (!candidate) {
          continue;
        }

        const key = [
          candidate.contractChangeId,
          candidate.filePath,
          candidate.lineNumber,
          candidate.columnNumber,
          candidate.usageType,
          candidate.propertyPath ?? ''
        ].join('|');
        if (!seen.has(key)) {
          seen.add(key);
          candidates.push(candidate);
        }
      }
    }

    return candidates.sort((a, b) => (
      confidenceOrder(a.confidence) - confidenceOrder(b.confidence)
      || a.filePath.localeCompare(b.filePath)
      || a.lineNumber - b.lineNumber
    ));
  }

  private matchUsage(
    consumerId: string,
    scanId: string,
    change: ContractChange,
    usage: DetectedApiUsage
  ): ImpactCandidate | null {
    const endpointMatched = this.matcher.endpointMatches({
      contractPath: change.path,
      contractMethod: change.method,
      consumerPath: usage.endpoint,
      consumerMethod: usage.httpMethod
    });

    if (!endpointMatched) {
      return null;
    }

    const changeProperty = propertyFromChange(change);
    const endpointOnly = endpointOnlyChangeTypes.has(change.changeType);
    const responseProperty = responsePropertyChangeTypes.has(change.changeType);
    const requestProperty = requestPropertyChangeTypes.has(change.changeType);

    if (endpointOnly && usage.usageType === ApiUsageType.ENDPOINT_CALL) {
      return this.candidate(consumerId, scanId, change, usage, {
        usageType: ApiUsageType.ENDPOINT_CALL,
        confidence: usage.confidence,
        message: `Potentially affected consumer code detected: this consumer calls ${change.method} ${change.path}, which changed in the contract.`
      });
    }

    if (
      responseProperty
      && changeProperty
      && (usage.usageType === ApiUsageType.RESPONSE_PROPERTY || usage.usageType === ApiUsageType.ENUM_REFERENCE)
      && propertyMatches(changeProperty, usage.propertyPath)
    ) {
      return this.candidate(consumerId, scanId, change, usage, {
        usageType: ApiUsageType.RESPONSE_PROPERTY,
        confidence: usage.confidence,
        message: `Potentially affected consumer code detected: response property "${changeProperty}" changed for ${change.method} ${change.path}.`
      });
    }

    if (
      requestProperty
      && changeProperty
      && usage.usageType === ApiUsageType.REQUEST_PROPERTY
      && propertyMatches(changeProperty, usage.propertyPath)
    ) {
      return this.candidate(consumerId, scanId, change, usage, {
        usageType: ApiUsageType.REQUEST_PROPERTY,
        confidence: usage.confidence,
        message: `Potentially affected consumer code detected: request property "${changeProperty}" changed for ${change.method} ${change.path}.`
      });
    }

    if (requestEndpointChangeTypes.has(change.changeType) && usage.usageType === ApiUsageType.ENDPOINT_CALL) {
      return this.candidate(consumerId, scanId, change, usage, {
        usageType: ApiUsageType.ENDPOINT_CALL,
        confidence: ImpactConfidence.MEDIUM,
        message: `Potentially affected consumer code detected: this consumer calls an endpoint whose request contract changed.`
      });
    }

    return null;
  }

  private candidate(
    consumerId: string,
    scanId: string,
    change: ContractChange,
    usage: DetectedApiUsage,
    overrides: { usageType: ApiUsageType; confidence: ImpactConfidence; message: string }
  ): ImpactCandidate {
    return {
      consumerId,
      scanId,
      contractChangeId: change.id,
      filePath: usage.filePath,
      lineNumber: usage.lineNumber,
      columnNumber: usage.columnNumber,
      symbol: usage.symbol,
      usageType: overrides.usageType,
      propertyPath: usage.propertyPath,
      endpoint: usage.endpoint,
      httpMethod: usage.httpMethod,
      confidence: overrides.confidence,
      message: overrides.message,
      snippet: usage.snippet
    };
  }
}

const endpointOnlyChangeTypes = new Set<ContractChangeType>([
  ContractChangeType.ENDPOINT_REMOVED,
  ContractChangeType.METHOD_REMOVED,
  ContractChangeType.RESPONSE_REMOVED,
  ContractChangeType.PARAMETER_TYPE_CHANGED,
  ContractChangeType.PARAMETER_NULLABILITY_CHANGED,
  ContractChangeType.PARAMETER_ENUM_VALUE_REMOVED,
  ContractChangeType.SECURITY_REQUIREMENT_ADDED,
  ContractChangeType.REQUEST_CONTENT_TYPE_CHANGED,
  ContractChangeType.RESPONSE_CONTENT_TYPE_CHANGED
]);

const responsePropertyChangeTypes = new Set<ContractChangeType>([
  ContractChangeType.RESPONSE_PROPERTY_REMOVED,
  ContractChangeType.RESPONSE_PROPERTY_TYPE_CHANGED,
  ContractChangeType.RESPONSE_PROPERTY_NULLABILITY_CHANGED,
  ContractChangeType.RESPONSE_ENUM_VALUE_REMOVED
]);

const requestPropertyChangeTypes = new Set<ContractChangeType>([
  ContractChangeType.REQUEST_PROPERTY_REMOVED,
  ContractChangeType.REQUEST_PROPERTY_TYPE_CHANGED,
  ContractChangeType.REQUEST_PROPERTY_NULLABILITY_CHANGED,
  ContractChangeType.REQUEST_ENUM_VALUE_REMOVED
]);

const requestEndpointChangeTypes = new Set<ContractChangeType>([
  ContractChangeType.REQUIRED_PARAMETER_ADDED,
  ContractChangeType.REQUIRED_REQUEST_PROPERTY_ADDED,
  ContractChangeType.REQUEST_CONTENT_TYPE_CHANGED
]);

function propertyFromChange(change: ContractChange) {
  const location = change.location as Prisma.JsonValue;
  if (isRecord(location) && typeof location.property === 'string') {
    return location.property;
  }
  return null;
}

function propertyMatches(changeProperty: string, usageProperty: string | undefined) {
  if (!usageProperty) {
    return false;
  }
  return (
    usageProperty === changeProperty
    || usageProperty.startsWith(`${changeProperty}.`)
    || changeProperty.startsWith(`${usageProperty}.`)
  );
}

function confidenceOrder(confidence: ImpactConfidence) {
  if (confidence === ImpactConfidence.HIGH) {
    return 0;
  }
  if (confidence === ImpactConfidence.MEDIUM) {
    return 1;
  }
  return 2;
}

function isRecord(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

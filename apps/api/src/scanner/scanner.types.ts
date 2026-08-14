import {
  ApiUsageType,
  ImpactConfidence,
  PropertyAccessType,
  ScanFileStatus,
  SourceLanguage
} from '@prisma/client';

export type SourceFileCandidate = {
  absolutePath: string;
  relativePath: string;
  language: SourceLanguage;
  size: number;
  status: ScanFileStatus;
  errorMessage?: string;
};

export type EndpointDescriptor = {
  endpoint: string | null;
  httpMethod: string | null;
  dynamicEndpoint: boolean;
  confidence: ImpactConfidence;
  clientName?: string;
};

export type SourceLocation = {
  filePath: string;
  lineNumber: number;
  columnNumber: number;
  symbol?: string;
  snippet?: string;
};

export type DetectedApiUsage = SourceLocation & {
  usageType: ApiUsageType;
  endpoint: string | null;
  httpMethod: string | null;
  propertyPath?: string;
  accessType?: PropertyAccessType;
  dynamicAccess?: boolean;
  confidence: ImpactConfidence;
};

export type FunctionEndpoint = EndpointDescriptor & {
  name: string;
  returnsData: boolean;
};

export type FileAnalysisResult = {
  usages: DetectedApiUsage[];
  functionEndpoints: FunctionEndpoint[];
};

export type ScanExecutionResult = {
  files: SourceFileCandidate[];
  usages: DetectedApiUsage[];
  filesScanned: number;
  filesSkipped: number;
};

export type ZipEntry = {
  filePath: string;
  data: Buffer;
};

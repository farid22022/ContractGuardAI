import type {
  ConsumerLanguage,
  ConsumerType,
  PackageManager
} from '@contractguard/shared';

export type User = {
  id: string;
  name: string;
  email: string;
};

export type ApiProvider = {
  id: string;
  name: string;
  description: string | null;
  baseUrl: string | null;
  projectId: string;
  createdAt: string;
  updatedAt: string;
};

export type Consumer = {
  id: string;
  name: string;
  description: string | null;
  type: ConsumerType;
  repositoryUrl: string | null;
  localPath: string | null;
  language: ConsumerLanguage;
  framework: string | null;
  packageManager: PackageManager;
  projectId: string;
  lastScan?: Scan | null;
  scanCount?: number;
  apiUsageCount?: number;
  impactCount?: number;
  createdAt: string;
  updatedAt: string;
};

export type ProjectSummary = {
  id: string;
  name: string;
  description: string | null;
  providerCount: number;
  consumerCount: number;
  contractCount: number;
  openFindingCount: number;
  affectedConsumerCount: number;
  affectedFileCount: number;
  health?: ProjectHealth;
  createdAt: string;
  updatedAt: string;
};

export type Project = {
  id: string;
  name: string;
  description: string | null;
  providers: ApiProvider[];
  consumers: Consumer[];
  contractCount: number;
  breakingChangeCount: number;
  openFindingCount: number;
  affectedConsumerCount: number;
  affectedFileCount: number;
  health?: ProjectHealth;
  latestAnalysis?: GitHubAnalysis | null;
  pendingRepairCount?: number;
  validatedRepairCount?: number;
  draftPullRequestCount?: number;
  activity?: ActivityLog[];
  recentContractChanges: ContractChange[];
  recentFindings: Finding[];
  createdAt: string;
  updatedAt: string;
};

export type ProjectHealth = {
  status: 'HEALTHY' | 'WARNING' | 'CRITICAL' | 'UNKNOWN';
  message: string;
};

export type ProjectInput = {
  name: string;
  description?: string;
};

export type ProviderInput = {
  name: string;
  description?: string;
  baseUrl?: string;
};

export type ConsumerInput = {
  name: string;
  description?: string;
  type: ConsumerType;
  repositoryUrl?: string;
  localPath?: string;
  language: ConsumerLanguage;
  framework?: string;
  packageManager: PackageManager;
};

export type SpecificationFormat = 'JSON' | 'YAML';
export type ContractSource = 'UPLOAD' | 'LOCAL' | 'GITHUB';
export type ChangeSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type FindingStatus = 'OPEN' | 'RESOLVED' | 'IGNORED';
export type ScanStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
export type ScanSourceType = 'LOCAL' | 'ZIP';
export type ScanFileStatus = 'SCANNED' | 'SKIPPED' | 'FAILED';
export type SourceLanguage = 'JAVASCRIPT' | 'TYPESCRIPT' | 'JSX' | 'TSX';
export type ApiUsageType =
  | 'ENDPOINT_CALL'
  | 'RESPONSE_PROPERTY'
  | 'REQUEST_PROPERTY'
  | 'TYPE_REFERENCE'
  | 'ENUM_REFERENCE'
  | 'API_CLIENT'
  | 'UNKNOWN';
export type PropertyAccessType = 'DIRECT' | 'OPTIONAL' | 'ELEMENT' | 'DESTRUCTURED' | 'DYNAMIC';
export type ImpactConfidence = 'HIGH' | 'MEDIUM' | 'LOW';
export type ImpactStatus = 'OPEN' | 'REVIEWED' | 'FALSE_POSITIVE';

export type Contract = {
  id: string;
  name: string;
  description: string | null;
  providerId: string;
  provider: ApiProvider & { project?: Pick<ProjectSummary, 'id' | 'name'> };
  versions: ContractVersion[];
  currentVersion?: ContractVersion | null;
  changes?: ContractChange[];
  versionCount: number;
  breakingChangeCount: number;
  _count?: {
    versions: number;
    changes: number;
  };
  createdAt: string;
  updatedAt: string;
};

export type ContractSummary = Contract;

export type ContractVersion = {
  id: string;
  contractId: string;
  versionLabel: string;
  specification: string;
  normalizedSpecification: string;
  specificationFormat: SpecificationFormat;
  openapiVersion: string;
  contentHash: string;
  source: ContractSource;
  commitSha: string | null;
  createdAt: string;
};

export type ContractChange = {
  id: string;
  contractId: string;
  oldVersionId: string;
  newVersionId: string;
  comparisonId: string;
  fingerprint: string;
  changeType: string;
  category: string;
  severity: ChangeSeverity;
  breaking: boolean;
  path: string | null;
  method: string | null;
  location: Record<string, unknown> | null;
  oldValue: unknown;
  newValue: unknown;
  summary: string;
  description: string;
  createdAt: string;
  oldVersion?: Pick<ContractVersion, 'id' | 'versionLabel'>;
  newVersion?: Pick<ContractVersion, 'id' | 'versionLabel'>;
  contract?: Contract;
  findings?: Finding[];
  impacts?: ConsumerImpact[];
  _count?: {
    impacts?: number;
  };
};

export type Finding = {
  id: string;
  projectId: string;
  contractChangeId: string;
  title: string;
  description: string;
  severity: ChangeSeverity;
  status: FindingStatus;
  createdAt: string;
  updatedAt: string;
  project?: Pick<ProjectSummary, 'id' | 'name'>;
  contractChange: ContractChange;
};

export type ValidationResult = {
  valid: boolean;
  openapiVersion?: string;
  format?: 'json' | 'yaml';
  title?: string;
  endpointCount?: number;
  schemaCount?: number;
  errors: Array<{ path: string; message: string }>;
  warnings: string[];
};

export type ContractInput = {
  name: string;
  description?: string;
  providerId: string;
  specification?: string;
  versionLabel?: string;
  fileName?: string;
};

export type ContractVersionInput = {
  specification: string;
  versionLabel?: string;
  fileName?: string;
  allowDuplicate?: boolean;
};

export type ComparisonResult = {
  comparisonId: string;
  oldVersion: string;
  newVersion: string;
  totalChanges: number;
  breakingChanges: number;
  nonBreakingChanges: number;
  changes: ContractChange[];
};

export type ScanFile = {
  id: string;
  scanId: string;
  filePath: string;
  language: SourceLanguage;
  size: number;
  status: ScanFileStatus;
  errorMessage: string | null;
  createdAt: string;
};

export type ApiUsage = {
  id: string;
  scanId: string;
  consumerId: string;
  filePath: string;
  lineNumber: number;
  columnNumber: number;
  symbol: string | null;
  usageType: ApiUsageType;
  endpoint: string | null;
  httpMethod: string | null;
  propertyPath: string | null;
  accessType: PropertyAccessType | null;
  dynamicAccess: boolean;
  confidence: ImpactConfidence;
  snippet: string | null;
  createdAt: string;
};

export type ConsumerImpact = {
  id: string;
  consumerId: string;
  contractChangeId: string;
  scanId: string;
  filePath: string;
  lineNumber: number;
  columnNumber: number;
  symbol: string | null;
  usageType: ApiUsageType;
  propertyPath: string | null;
  endpoint: string | null;
  httpMethod: string | null;
  confidence: ImpactConfidence;
  status: ImpactStatus;
  message: string;
  snippet: string | null;
  createdAt: string;
  updatedAt: string;
  consumer?: Consumer;
  scan?: Pick<Scan, 'id' | 'status' | 'createdAt' | 'completedAt'>;
  contractChange: ContractChange;
};

export type Scan = {
  id: string;
  consumerId: string;
  consumer?: Consumer;
  status: ScanStatus;
  sourceType: ScanSourceType;
  rootPath: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  filesScanned: number;
  filesSkipped: number;
  usagesFound: number;
  impactsFound: number;
  errorMessage: string | null;
  files?: ScanFile[];
  apiUsages?: ApiUsage[];
  impacts?: ConsumerImpact[];
  _count?: {
    files?: number;
    apiUsages?: number;
    impacts?: number;
  };
  createdAt: string;
};

export type ScanReport = {
  scanId: string;
  consumer: string;
  status: ScanStatus;
  sourceType: ScanSourceType;
  rootPath: string | null;
  filesScanned: number;
  filesSkipped: number;
  apiUsages: number;
  impactsFound: number;
  durationMs: number | null;
  generatedAt: string;
  usages: ApiUsage[];
  impacts: ConsumerImpact[];
};

export type AiRunStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'TIMEOUT' | 'CANCELLED';
export type AgentTaskType =
  | 'IMPACT_ANALYSIS'
  | 'REPAIR_PLANNING'
  | 'PATCH_PROPOSAL'
  | 'TEST_PROPOSAL'
  | 'VALIDATION_ANALYSIS';
export type AgentTaskStatus = AiRunStatus;
export type AiConfidence = 'HIGH' | 'MEDIUM' | 'LOW';
export type RepairRisk = 'LOW' | 'MEDIUM' | 'HIGH';
export type RepairProposalStatus =
  | 'PROPOSED'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUPERSEDED'
  | 'STALE'
  | 'INVALID';
export type TestProposalStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED';
export type RepairReviewDecision = 'APPROVED' | 'REJECTED';
export type RepairRunStatus =
  | 'PENDING'
  | 'PREPARING'
  | 'PATCHING'
  | 'INSTALLING'
  | 'TYPECHECKING'
  | 'LINTING'
  | 'TESTING'
  | 'BUILDING'
  | 'CONTRACT_TESTING'
  | 'PACT_TESTING'
  | 'SCANNING'
  | 'VERIFYING'
  | 'COMPLETED'
  | 'FAILED'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'CLEANUP_FAILED';
export type ValidationStage =
  | 'SETUP'
  | 'BASELINE'
  | 'PATCH'
  | 'INSTALL'
  | 'LINT'
  | 'TYPECHECK'
  | 'TEST'
  | 'BUILD'
  | 'CONTRACT_TEST'
  | 'PACT_TEST'
  | 'POST_SCAN'
  | 'VERIFY'
  | 'CLEANUP';
export type ValidationRunStatus = 'PENDING' | 'RUNNING' | 'PASSED' | 'FAILED' | 'SKIPPED' | 'TIMEOUT';
export type ValidationOverallStatus = 'PASSED' | 'FAILED' | 'PARTIAL' | 'NOT_VALIDATED';
export type RepairVerificationStatus = 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'FAILED' | 'NOT_VALIDATED';

export type AiStatus = {
  available: boolean;
  baseUrl: string;
  model: string;
  reason?: string;
};

export type AiSummary = {
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  repairProposals: number;
  approvedProposals: number;
  rejectedProposals: number;
};

export type AgentTask = {
  id: string;
  aiRunId: string;
  taskType: AgentTaskType;
  status: AgentTaskStatus;
  inputSummary: string | null;
  outputSummary: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  errorMessage: string | null;
  createdAt: string;
};

export type AiRun = {
  id: string;
  projectId: string;
  consumerId: string;
  contractChangeId: string;
  impactId: string;
  status: AiRunStatus;
  model: string;
  promptVersion: string;
  temperature: number | null;
  inputHash: string | null;
  outputHash: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  errorMessage: string | null;
  createdAt: string;
  project?: Pick<ProjectSummary, 'id' | 'name'>;
  consumer?: Pick<Consumer, 'id' | 'name' | 'projectId'>;
  contractChange?: ContractChange;
  impact?: ConsumerImpact;
  tasks?: AgentTask[];
  repairProposals?: RepairProposal[];
};

export type RepairProposal = {
  id: string;
  aiRunId: string;
  impactId: string;
  githubAnalysisId?: string | null;
  title: string;
  summary: string;
  reasoning: string;
  confidence: AiConfidence;
  risk: RepairRisk;
  status: RepairProposalStatus;
  originalFilePath: string;
  originalCode: string;
  proposedCode: string;
  diff: string;
  validationMessage: string | null;
  originalCodeHash: string;
  proposalHash: string;
  currentCodeHash?: string | null;
  isStale?: boolean;
  staleReason?: string | null;
  createdAt: string;
  updatedAt: string;
  aiRun?: AiRun;
  impact?: ConsumerImpact;
  tests?: TestProposal[];
  reviews?: RepairReview[];
  auditLogs?: RepairAuditLog[];
  repairRuns?: RepairRun[];
};

export type TestProposal = {
  id: string;
  repairProposalId: string;
  framework: string;
  testType: string;
  filePath: string;
  testCode: string;
  reason: string;
  status: TestProposalStatus;
  createdAt: string;
};

export type RepairReview = {
  id: string;
  repairProposalId: string;
  reviewerId: string;
  decision: RepairReviewDecision;
  reason: string | null;
  createdAt: string;
  reviewer?: Pick<User, 'id' | 'name' | 'email'>;
};

export type RepairAuditLog = {
  id: string;
  repairProposalId: string;
  userId: string | null;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

export type AnalyzeImpactResponse = {
  aiRunId: string;
  status: AiRunStatus;
};

export type DockerStatus = {
  available: boolean;
  version: string | null;
  reason: string | null;
  mocked: boolean;
};

export type ValidationRun = {
  id: string;
  repairRunId: string;
  stage: ValidationStage;
  status: ValidationRunStatus;
  command: string | null;
  exitCode: number | null;
  durationMs: number | null;
  stdout: string | null;
  stderr: string | null;
  summary: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type ValidationResultSummary = {
  id: string;
  repairRunId: string;
  overallStatus: ValidationOverallStatus;
  buildStatus: ValidationRunStatus;
  testStatus: ValidationRunStatus;
  contractStatus: ValidationRunStatus;
  typecheckStatus: ValidationRunStatus;
  lintStatus: ValidationRunStatus;
  pactStatus: ValidationRunStatus;
  summary: string;
  score: number;
  createdAt: string;
};

export type PatchApplication = {
  id: string;
  repairRunId: string;
  repairProposalId: string;
  status: 'PENDING' | 'APPLIED' | 'FAILED' | 'REJECTED';
  filesChanged: number;
  linesAdded: number;
  linesRemoved: number;
  originalHash: string | null;
  resultHash: string | null;
  errorMessage: string | null;
  createdAt: string;
};

export type RepairVerification = {
  id: string;
  repairRunId: string;
  status: RepairVerificationStatus;
  score: number;
  summary: string;
  requiredChecks: Record<string, unknown> | null;
  createdAt: string;
};

export type RepairImpactResult = {
  id: string;
  repairRunId: string;
  originalImpactId: string;
  status: 'RESOLVED' | 'AFFECTED' | 'UNKNOWN';
  affectedBefore: boolean;
  affectedAfter: boolean;
  summary: string;
  createdAt: string;
};

export type RepairRun = {
  id: string;
  repairProposalId: string;
  consumerId: string;
  projectId: string;
  status: RepairRunStatus;
  workspacePath: string | null;
  containerId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  project?: Pick<ProjectSummary, 'id' | 'name'>;
  consumer?: Pick<Consumer, 'id' | 'name' | 'projectId' | 'localPath'>;
  repairProposal?: RepairProposal;
  validationRuns?: ValidationRun[];
  validationResult?: ValidationResultSummary | null;
  patchApplication?: PatchApplication | null;
  repairVerification?: RepairVerification | null;
  repairImpactResult?: RepairImpactResult | null;
};

export type RepairRunReport = {
  repairRunId: string;
  repairProposalId: string;
  projectId: string;
  consumerId: string;
  status: RepairRunStatus;
  overallStatus: RepairVerificationStatus;
  score: number;
  patch: {
    status: string;
    filesChanged: number;
    linesAdded: number;
    linesRemoved: number;
  } | null;
  validation: {
    typecheck: ValidationRunStatus;
    lint: ValidationRunStatus;
    tests: ValidationRunStatus;
    build: ValidationRunStatus;
    contract: ValidationRunStatus;
    pact: ValidationRunStatus;
    summary: string;
  } | null;
  postRepairScan: string;
  stages: Array<{
    stage: ValidationStage;
    status: ValidationRunStatus;
    exitCode: number | null;
    durationMs: number | null;
    summary: string | null;
  }>;
};

export type GitHubConnectionStatus = 'ACTIVE' | 'DISCONNECTED' | 'ERROR' | 'REVOKED';
export type GitHubRepositoryStatus = 'CONNECTED' | 'SYNCING' | 'SYNCED' | 'ERROR' | 'DISCONNECTED';
export type RepositoryRole = 'PROVIDER' | 'CONSUMER' | 'BOTH';
export type GitHubRepairBranchStatus = 'CREATING' | 'CREATED' | 'PUSHED' | 'STALE' | 'FAILED' | 'DELETED';
export type GitHubPullRequestStatus = 'OPEN' | 'CLOSED' | 'MERGED' | 'DRAFT' | 'ERROR';
export type GitHubCheckRunStatus = 'QUEUED' | 'IN_PROGRESS' | 'COMPLETED' | 'UNKNOWN';
export type GitHubCheckConclusion =
  | 'SUCCESS'
  | 'FAILURE'
  | 'NEUTRAL'
  | 'CANCELLED'
  | 'SKIPPED'
  | 'TIMED_OUT'
  | 'ACTION_REQUIRED'
  | 'UNKNOWN';

export type GitHubStatus = {
  configured: boolean;
  mocked: boolean;
  mode?: 'mock' | 'app' | 'unconfigured';
  appName: string;
  appSlug?: string | null;
  appUrl: string | null;
  callbackUrl?: string | null;
  apiUrl: string;
  apiVersion: string;
  missing?: string[];
  reason: string | null;
};

export type GitHubConnection = {
  id: string;
  userId: string;
  githubUserId: string | null;
  githubUsername: string;
  installationId: string;
  status: GitHubConnectionStatus;
  tokenStored?: boolean;
  tokenExpiresAt?: string | null;
  connectedAt: string;
  lastSyncedAt: string | null;
  repositories?: GitHubRepository[];
  _count?: { repositories: number };
  createdAt: string;
  updatedAt: string;
};

export type GitHubRepository = {
  id: string;
  connectionId: string;
  githubRepositoryId: string;
  owner: string;
  name: string;
  fullName: string;
  htmlUrl: string;
  cloneUrl: string | null;
  defaultBranch: string;
  private: boolean;
  visibility: string;
  language: string | null;
  description: string | null;
  installationId: string;
  status: GitHubRepositoryStatus;
  lastSyncedAt: string | null;
  configurations?: RepositoryConfiguration[];
  _count?: {
    providerAnalyses?: number;
    pullRequests?: number;
  };
  createdAt: string;
  updatedAt: string;
};

export type GitHubBranch = {
  name: string;
  sha: string;
};

export type GitHubRepositoryFile = {
  path: string;
  type: 'file' | 'dir';
  size: number | null;
};

export type RepositoryConfiguration = {
  id: string;
  githubRepositoryId: string;
  projectId: string;
  role: RepositoryRole;
  contractPath: string | null;
  sourceDirectory: string | null;
  packageManager: string | null;
  baseBranch: string;
  validationConfig: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
};

export type GitHubRepairBranch = {
  id: string;
  repairRunId: string;
  repositoryId: string;
  branchName: string;
  baseBranch: string;
  baseCommitSha: string;
  headCommitSha: string | null;
  status: GitHubRepairBranchStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export type GitHubCheckStatus = {
  id: string;
  repairRunId: string;
  prId: string;
  checkName: string;
  status: GitHubCheckRunStatus;
  conclusion: GitHubCheckConclusion;
  url: string | null;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
};

export type GitHubPullRequest = {
  id: string;
  repairRunId: string;
  repositoryId: string;
  branchId: string;
  githubPrNumber: number;
  title: string;
  body: string;
  url: string;
  baseBranch: string;
  headBranch: string;
  state: GitHubPullRequestStatus;
  draft: boolean;
  mergeable: boolean | null;
  mergeState: string | null;
  repository?: GitHubRepository;
  branch?: GitHubRepairBranch;
  checks?: GitHubCheckStatus[];
  repairRun?: RepairRun;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  mergedAt: string | null;
};

export type GitHubAnalysisStatus =
  | 'QUEUED'
  | 'CLONING'
  | 'PARSING'
  | 'COMPARING'
  | 'SCANNING'
  | 'AI_ANALYSIS'
  | 'PATCH_GENERATION'
  | 'VALIDATING'
  | 'READY_FOR_REVIEW'
  | 'COMPLETED'
  | 'FAILED';

export type GitHubAnalysisStepStatus = 'PENDING' | 'RUNNING' | 'PASSED' | 'SKIPPED' | 'FAILED';

export type GitHubAnalysisStep = {
  id: string;
  analysisId: string;
  name: string;
  status: GitHubAnalysisStepStatus;
  summary: string | null;
  metadata: Record<string, unknown> | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type GitHubAnalysis = {
  id: string;
  userId: string;
  projectId: string;
  project?: Pick<ProjectSummary, 'id' | 'name'>;
  providerRepositoryId: string;
  providerRepository?: GitHubRepository;
  providerBranch: string;
  providerBaseCommitSha: string | null;
  providerTargetCommitSha: string | null;
  consumerRepositoryIds: string[];
  consumerBranches: Record<string, string> | null;
  status: GitHubAnalysisStatus;
  summary: string | null;
  errorMessage: string | null;
  workspacePath: string | null;
  steps?: GitHubAnalysisStep[];
  repairProposals?: RepairProposal[];
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
};

export type ProjectGitHubSummary = {
  projectId: string;
  connected: boolean;
  primaryRepository: GitHubRepository | null;
  repositories: GitHubRepository[];
  openContractGuardPrs: number;
  verifiedRepairs: number;
  failedGitHubOperations: number;
};

export type DashboardSummary = {
  projects: number;
  apiProviders: number;
  consumers: number;
  contracts: number;
  breakingChanges: number;
  pendingRepairs: number;
  validatedRepairs: number;
  draftPullRequests: number;
  activeAnalyses: number;
  unreadNotifications: number;
  healthyProjects: number;
  warningProjects: number;
  criticalProjects: number;
  unknownProjects: number;
};

export type NotificationType =
  | 'BREAKING_CHANGE_DETECTED'
  | 'ANALYSIS_COMPLETED'
  | 'VALIDATION_COMPLETED'
  | 'VALIDATION_FAILED'
  | 'REPAIR_READY'
  | 'PR_CREATED'
  | 'PR_MERGED'
  | 'ANALYSIS_FAILED';

export type Notification = {
  id: string;
  userId: string;
  projectId: string | null;
  type: NotificationType;
  title: string;
  message: string;
  resourceType: string | null;
  resourceId: string | null;
  read: boolean;
  createdAt: string;
  readAt: string | null;
};

export type ActivityResult = 'SUCCESS' | 'WARNING' | 'FAILED' | 'INFO';

export type ActivityLog = {
  id: string;
  userId: string | null;
  projectId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  title: string;
  message: string;
  result: ActivityResult;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  project?: Pick<ProjectSummary, 'id' | 'name'> | null;
  user?: Pick<User, 'id' | 'name' | 'email'> | null;
};

export type SystemHealth = {
  status: 'ok' | 'degraded';
  components: {
    backend: { ok: boolean };
    database: { ok: boolean; reason?: string };
    worker: {
      ok: boolean;
      queue: { queued: number; active: number; concurrency: number };
    };
    docker: { ok: boolean; mocked: boolean; version: string | null; reason: string | null };
    ollama: { ok: boolean; model: string; reason: string | null };
    github: { ok: boolean; mocked: boolean; connected: boolean; reason: string | null };
    storage: {
      ok: boolean;
      totalBytes?: number;
      freeBytes?: number;
      usedBytes?: number;
      usedPercent?: number;
      reason?: string;
    };
  };
  timestamp: string;
};

export type PlatformMetrics = {
  analyses: {
    total: number;
    successful: number;
    failed: number;
    successRate: number;
    averageDurationMs: number | null;
  };
  ai: {
    totalRuns: number;
    averageDurationMs: number | null;
  };
  validation: {
    totalRuns: number;
    completedRuns: number;
    verifiedRepairs: number;
    successRate: number;
    averageDurationMs: number | null;
  };
  contract: {
    breakingChanges: number;
  };
  pullRequests: {
    repairRunsWithPr: number;
    created: number;
    successRate: number;
  };
  queue: {
    queued: number;
    active: number;
    concurrency: number;
  };
  timestamp: string;
};

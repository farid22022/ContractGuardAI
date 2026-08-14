export type GitHubRepositorySummary = {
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
};

export type GitHubInstallationInfo = {
  installationId: string;
  accountId: string | null;
  accountLogin: string;
  accountType: string | null;
  htmlUrl: string | null;
};

export type GitHubBranchInfo = {
  name: string;
  sha: string;
};

export type GitHubFileInfo = {
  path: string;
  sha: string;
  content: string;
};

export type GitHubTreeFileInfo = {
  path: string;
  type: 'file' | 'dir';
  size: number | null;
};

export type GitHubCommitFile = {
  path: string;
  content: string;
};

export type GitHubCommitResult = {
  sha: string;
};

export type GitHubPullRequestResult = {
  number: number;
  url: string;
  state: 'open' | 'closed';
  draft: boolean;
  mergeable: boolean | null;
  mergeState: string | null;
};

export type GitHubCheckInfo = {
  name: string;
  status: 'queued' | 'in_progress' | 'completed' | 'unknown';
  conclusion: string | null;
  url: string | null;
  startedAt: string | null;
  completedAt: string | null;
};

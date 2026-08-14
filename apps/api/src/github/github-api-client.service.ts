import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createSign } from 'crypto';
import {
  GitHubBranchInfo,
  GitHubCheckInfo,
  GitHubCommitFile,
  GitHubCommitResult,
  GitHubFileInfo,
  GitHubInstallationInfo,
  GitHubPullRequestResult,
  GitHubRepositorySummary,
  GitHubTreeFileInfo
} from './github.types';

@Injectable()
export class GitHubApiClientService {
  constructor(private readonly config: ConfigService) {}

  status() {
    const mocked = this.mocked;
    const missing = [
      ['GITHUB_APP_ID', this.appId],
      ['GITHUB_PRIVATE_KEY', this.privateKey],
      ['GITHUB_APP_NAME', this.appSlug]
    ]
      .filter(([, value]) => !value)
      .map(([name]) => name);
    const appConfigured = missing.length === 0;
    const configured = mocked || appConfigured;
    return {
      configured,
      mocked,
      mode: mocked ? 'mock' : appConfigured ? 'app' : 'unconfigured',
      appName: this.appName,
      appSlug: this.appSlug,
      appUrl: this.installUrl(null),
      callbackUrl: this.callbackUrl,
      apiUrl: this.apiUrl,
      apiVersion: this.apiVersion,
      missing,
      reason: configured ? null : `GitHub App credentials are not configured: ${missing.join(', ')}.`
    };
  }

  connectUrl(state?: string) {
    if (this.mocked) {
      return { url: '/settings/integrations/github?mock=1' };
    }
    if (!this.appId || !this.privateKey) {
      throw new BadRequestException({
        code: 'GITHUB_APP_NOT_CONFIGURED',
        message: 'GitHub App credentials are not configured.'
      });
    }
    const url = this.installUrl(state ?? null);
    if (url) {
      return { url };
    }
    throw new BadRequestException({
      code: 'GITHUB_APP_NOT_CONFIGURED',
      message: 'GitHub App credentials are not configured.'
    });
  }

  async getInstallation(installationId: string): Promise<GitHubInstallationInfo> {
    if (this.mocked) {
      return {
        installationId,
        accountId: this.config.get<string>('GITHUB_MOCK_USER_ID') ?? '100',
        accountLogin: this.config.get<string>('GITHUB_MOCK_USERNAME') ?? 'contractguard-demo',
        accountType: 'User',
        htmlUrl: 'https://github.com/contractguard-demo'
      };
    }

    const installation = await this.appRequest<Record<string, unknown>>(`/app/installations/${installationId}`);
    const account = installation.account && typeof installation.account === 'object'
      ? installation.account as Record<string, unknown>
      : {};
    return {
      installationId: String(installation.id ?? installationId),
      accountId: account.id === undefined || account.id === null ? null : String(account.id),
      accountLogin: String(account.login ?? account.name ?? 'github-installation'),
      accountType: typeof account.type === 'string' ? account.type : null,
      htmlUrl: typeof account.html_url === 'string' ? account.html_url : null
    };
  }

  async listRepositories(installationId: string): Promise<GitHubRepositorySummary[]> {
    if (this.mocked) {
      return mockRepositories();
    }

    const response = await this.request<{ repositories: Array<Record<string, unknown>> }>(
      installationId,
      '/installation/repositories'
    );
    return response.repositories.map((repo) => normalizeRepository(repo));
  }

  async branchExists(installationId: string, owner: string, repo: string, branch: string) {
    if (this.mocked) {
      const existing = this.config.get<string>('GITHUB_MOCK_EXISTING_BRANCH');
      return existing ? existing.split(',').map((item) => item.trim()).includes(branch) : false;
    }
    try {
      await this.getBranch(installationId, owner, repo, branch);
      return true;
    } catch {
      return false;
    }
  }

  async listBranches(installationId: string, owner: string, repo: string): Promise<GitHubBranchInfo[]> {
    if (this.mocked) {
      return mockBranches(repo);
    }

    const branches = await this.request<Array<Record<string, unknown>>>(
      installationId,
      `/repos/${owner}/${repo}/branches`
    );
    return branches.map((branch) => {
      const commit = branch.commit && typeof branch.commit === 'object'
        ? branch.commit as Record<string, unknown>
        : {};
      return {
        name: String(branch.name ?? ''),
        sha: String(commit.sha ?? '')
      };
    });
  }

  async getBranch(
    installationId: string,
    owner: string,
    repo: string,
    branch: string
  ): Promise<GitHubBranchInfo> {
    if (this.mocked) {
      return {
        name: branch,
        sha: mockShaForBranch(branch, this.config.get<string>('GITHUB_MOCK_BASE_SHA') ?? 'mock-base-sha')
      };
    }

    const encoded = encodeURIComponent(`heads/${branch}`);
    const ref = await this.request<{ object: { sha: string } }>(
      installationId,
      `/repos/${owner}/${repo}/git/ref/${encoded}`
    );
    return { name: branch, sha: ref.object.sha };
  }

  async getFile(
    installationId: string,
    owner: string,
    repo: string,
    path: string,
    ref: string
  ): Promise<GitHubFileInfo> {
    if (this.mocked) {
      const content = mockFileContent(path, ref, this.config.get<string>('GITHUB_MOCK_FILE_CONTENT'));
      return { path, sha: sha256(content), content };
    }

    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const file = await this.request<{ sha: string; content: string; encoding: string }>(
      installationId,
      `/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`
    );
    const content = file.encoding === 'base64'
      ? Buffer.from(file.content.replace(/\s/g, ''), 'base64').toString('utf8')
      : file.content;
    return { path, sha: file.sha, content };
  }

  async listFiles(
    installationId: string,
    owner: string,
    repo: string,
    ref: string
  ): Promise<GitHubTreeFileInfo[]> {
    if (this.mocked) {
      return mockFiles(repo);
    }

    const branch = await this.getBranch(installationId, owner, repo, ref);
    const tree = await this.request<{ tree: Array<Record<string, unknown>> }>(
      installationId,
      `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch.sha)}?recursive=1`
    );
    return tree.tree.map((item) => ({
      path: String(item.path ?? ''),
      type: item.type === 'tree' ? 'dir' : 'file',
      size: typeof item.size === 'number' ? item.size : null
    }));
  }

  async createBranch(input: {
    installationId: string;
    owner: string;
    repo: string;
    branch: string;
    baseSha: string;
  }) {
    if (this.mocked) {
      return { name: input.branch, sha: input.baseSha };
    }

    await this.request(input.installationId, `/repos/${input.owner}/${input.repo}/git/refs`, {
      method: 'POST',
      body: {
        ref: `refs/heads/${input.branch}`,
        sha: input.baseSha
      }
    });
    return { name: input.branch, sha: input.baseSha };
  }

  async createCommit(input: {
    installationId: string;
    owner: string;
    repo: string;
    branch: string;
    baseSha: string;
    message: string;
    files: GitHubCommitFile[];
  }): Promise<GitHubCommitResult> {
    if (this.mocked) {
      return { sha: sha256(`${input.branch}:${input.message}:${JSON.stringify(input.files)}`).slice(0, 40) };
    }

    const baseCommit = await this.request<{ tree: { sha: string } }>(
      input.installationId,
      `/repos/${input.owner}/${input.repo}/git/commits/${input.baseSha}`
    );
    const treeItems = await Promise.all(
      input.files.map(async (file) => {
        const blob = await this.request<{ sha: string }>(
          input.installationId,
          `/repos/${input.owner}/${input.repo}/git/blobs`,
          {
            method: 'POST',
            body: { content: file.content, encoding: 'utf-8' }
          }
        );
        return {
          path: file.path,
          mode: '100644',
          type: 'blob',
          sha: blob.sha
        };
      })
    );
    const tree = await this.request<{ sha: string }>(
      input.installationId,
      `/repos/${input.owner}/${input.repo}/git/trees`,
      {
        method: 'POST',
        body: {
          base_tree: baseCommit.tree.sha,
          tree: treeItems
        }
      }
    );
    const commit = await this.request<{ sha: string }>(
      input.installationId,
      `/repos/${input.owner}/${input.repo}/git/commits`,
      {
        method: 'POST',
        body: {
          message: input.message,
          tree: tree.sha,
          parents: [input.baseSha]
        }
      }
    );
    await this.request(input.installationId, `/repos/${input.owner}/${input.repo}/git/refs/heads/${encodeURIComponent(input.branch)}`, {
      method: 'PATCH',
      body: { sha: commit.sha, force: false }
    });
    return { sha: commit.sha };
  }

  async createDraftPullRequest(input: {
    installationId: string;
    owner: string;
    repo: string;
    title: string;
    body: string;
    head: string;
    base: string;
  }): Promise<GitHubPullRequestResult> {
    if (this.mocked) {
      const number = Number.parseInt(this.config.get<string>('GITHUB_MOCK_PR_NUMBER') ?? '42', 10);
      return {
        number,
        url: `https://github.com/${input.owner}/${input.repo}/pull/${number}`,
        state: 'open',
        draft: true,
        mergeable: null,
        mergeState: 'unknown'
      };
    }

    const pr = await this.request<Record<string, unknown>>(
      input.installationId,
      `/repos/${input.owner}/${input.repo}/pulls`,
      {
        method: 'POST',
        body: {
          title: input.title,
          body: input.body,
          head: input.head,
          base: input.base,
          draft: true
        }
      }
    );
    return normalizePullRequest(pr);
  }

  async listChecks(
    installationId: string,
    owner: string,
    repo: string,
    ref: string
  ): Promise<GitHubCheckInfo[]> {
    if (this.mocked) {
      return [
        {
          name: 'ContractGuard mock CI',
          status: 'completed',
          conclusion: 'success',
          url: `https://github.com/${owner}/${repo}/actions`,
          startedAt: null,
          completedAt: new Date().toISOString()
        }
      ];
    }

    const checks = await this.request<{ check_runs: Array<Record<string, unknown>> }>(
      installationId,
      `/repos/${owner}/${repo}/commits/${encodeURIComponent(ref)}/check-runs`
    );
    return checks.check_runs.map((check) => ({
      name: String(check.name ?? 'GitHub check'),
      status: normalizeCheckStatus(String(check.status ?? 'unknown')),
      conclusion: typeof check.conclusion === 'string' ? check.conclusion : null,
      url: typeof check.html_url === 'string' ? check.html_url : null,
      startedAt: typeof check.started_at === 'string' ? check.started_at : null,
      completedAt: typeof check.completed_at === 'string' ? check.completed_at : null
    }));
  }

  private async request<T>(
    installationId: string,
    path: string,
    options: { method?: string; body?: unknown } = {}
  ): Promise<T> {
    const token = await this.installationToken(installationId);
    const response = await fetch(`${this.apiUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': this.apiVersion
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`GitHub API request failed with ${response.status}: ${text.slice(0, 500)}`);
    }
    return response.json() as Promise<T>;
  }

  private async appRequest<T>(
    path: string,
    options: { method?: string; body?: unknown } = {}
  ): Promise<T> {
    const response = await fetch(`${this.apiUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.appJwt()}`,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': this.apiVersion
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`GitHub App API request failed with ${response.status}: ${text.slice(0, 500)}`);
    }
    return response.json() as Promise<T>;
  }

  private async installationToken(installationId: string) {
    const jwt = this.appJwt();
    const response = await fetch(`${this.apiUrl}/app/installations/${installationId}/access_tokens`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${jwt}`,
        'X-GitHub-Api-Version': this.apiVersion
      }
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`GitHub installation token request failed with ${response.status}: ${text.slice(0, 500)}`);
    }
    const body = await response.json() as { token: string };
    return body.token;
  }

  private appJwt() {
    if (!this.appId || !this.privateKey) {
      throw new Error('GitHub App credentials are not configured.');
    }
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64url(JSON.stringify({
      iat: now - 60,
      exp: now + 540,
      iss: this.appId
    }));
    const input = `${header}.${payload}`;
    const signer = createSign('RSA-SHA256');
    signer.update(input);
    signer.end();
    return `${input}.${base64url(signer.sign(this.privateKey))}`;
  }

  private get mocked() {
    return this.config.get<string>('GITHUB_MOCK') === '1' || this.config.get<string>('GITHUB_MOCK_GITHUB') === '1';
  }

  private get appId() {
    return this.config.get<string>('GITHUB_APP_ID');
  }

  private get appName() {
    return this.config.get<string>('GITHUB_APP_NAME') ?? 'ContractGuard AI';
  }

  private get appSlug() {
    const configured = this.config.get<string>('GITHUB_APP_SLUG') ?? this.config.get<string>('GITHUB_APP_NAME') ?? this.appName;
    return slugifyAppName(configured);
  }

  private get callbackUrl() {
    return this.config.get<string>('GITHUB_CALLBACK_URL') ?? this.config.get<string>('GITHUB_APP_CALLBACK_URL') ?? null;
  }

  private installUrl(state: string | null) {
    const explicit = this.config.get<string>('GITHUB_APP_URL') ?? this.config.get<string>('GITHUB_INSTALLATION_URL');
    const base = explicit ?? (this.appSlug ? `https://github.com/apps/${this.appSlug}/installations/new` : null);
    if (!base) {
      return null;
    }
    const url = new URL(base);
    if (state) {
      url.searchParams.set('state', state);
    }
    return url.toString();
  }

  private get privateKey() {
    const raw = this.config.get<string>('GITHUB_PRIVATE_KEY') ?? this.config.get<string>('GITHUB_APP_PRIVATE_KEY');
    return raw ? raw.replace(/\\n/g, '\n') : null;
  }

  private get apiUrl() {
    return this.config.get<string>('GITHUB_API_URL') ?? 'https://api.github.com';
  }

  private get apiVersion() {
    return this.config.get<string>('GITHUB_API_VERSION') ?? '2022-11-28';
  }
}

function normalizeRepository(repo: Record<string, unknown>): GitHubRepositorySummary {
  const owner = repo.owner && typeof repo.owner === 'object' && 'login' in repo.owner
    ? String((repo.owner as { login?: unknown }).login ?? '')
    : String(repo.full_name ?? '').split('/')[0] ?? '';
  const name = String(repo.name ?? '');
  return {
    githubRepositoryId: String(repo.id ?? ''),
    owner,
    name,
    fullName: String(repo.full_name ?? `${owner}/${name}`),
    htmlUrl: String(repo.html_url ?? ''),
    cloneUrl: typeof repo.clone_url === 'string' ? repo.clone_url : null,
    defaultBranch: String(repo.default_branch ?? 'main'),
    private: Boolean(repo.private),
    visibility: String(repo.visibility ?? (repo.private ? 'private' : 'public')),
    language: typeof repo.language === 'string' ? repo.language : null,
    description: typeof repo.description === 'string' ? repo.description : null
  };
}

function normalizePullRequest(pr: Record<string, unknown>): GitHubPullRequestResult {
  return {
    number: Number(pr.number),
    url: String(pr.html_url ?? ''),
    state: pr.state === 'closed' ? 'closed' : 'open',
    draft: Boolean(pr.draft),
    mergeable: typeof pr.mergeable === 'boolean' ? pr.mergeable : null,
    mergeState: typeof pr.mergeable_state === 'string' ? pr.mergeable_state : null
  };
}

function normalizeCheckStatus(value: string) {
  if (value === 'queued' || value === 'in_progress' || value === 'completed') {
    return value;
  }
  return 'unknown';
}

function mockRepositories(): GitHubRepositorySummary[] {
  return [
    {
      githubRepositoryId: '1000',
      owner: 'contractguard-demo',
      name: 'provider',
      fullName: 'contractguard-demo/provider',
      htmlUrl: 'https://github.com/contractguard-demo/provider',
      cloneUrl: 'https://github.com/contractguard-demo/provider.git',
      defaultBranch: 'main',
      private: true,
      visibility: 'private',
      language: 'TypeScript',
      description: 'Mock API provider repository with an OpenAPI contract.'
    },
    {
      githubRepositoryId: '1001',
      owner: 'contractguard-demo',
      name: 'consumer',
      fullName: 'contractguard-demo/consumer',
      htmlUrl: 'https://github.com/contractguard-demo/consumer',
      cloneUrl: 'https://github.com/contractguard-demo/consumer.git',
      defaultBranch: 'main',
      private: true,
      visibility: 'private',
      language: 'TypeScript',
      description: 'Mock consumer repository for ContractGuard repair PRs.'
    }
  ];
}

function mockBranches(repo: string): GitHubBranchInfo[] {
  if (repo === 'provider') {
    return [
      { name: 'main', sha: 'mock-base-sha' },
      { name: 'breaking-email-rename', sha: 'mock-breaking-sha' }
    ];
  }
  return [
    { name: 'main', sha: 'mock-consumer-main-sha' },
    { name: 'contractguard-ready', sha: 'mock-consumer-ready-sha' }
  ];
}

function mockFiles(repo: string): GitHubTreeFileInfo[] {
  if (repo === 'provider') {
    return [
      { path: 'openapi.yaml', type: 'file', size: Buffer.byteLength(defaultProviderBaseSpec(), 'utf8') },
      { path: 'src/server.ts', type: 'file', size: 320 }
    ];
  }
  return [
    { path: 'src/app/customer/page.tsx', type: 'file', size: Buffer.byteLength(defaultMockFile(), 'utf8') },
    { path: 'package.json', type: 'file', size: 540 }
  ];
}

function mockShaForBranch(branch: string, baseSha: string) {
  if (branch === 'breaking-email-rename') {
    return 'mock-breaking-sha';
  }
  if (branch === 'contractguard-ready') {
    return 'mock-consumer-ready-sha';
  }
  return branch === 'main' ? baseSha : sha256(branch).slice(0, 40);
}

function mockFileContent(path: string, ref: string, configuredContent: string | undefined) {
  if (path.toLowerCase().includes('openapi')) {
    return ref.includes('breaking') || ref.includes('head') ? defaultProviderBreakingSpec() : defaultProviderBaseSpec();
  }
  return configuredContent ?? defaultMockFile();
}

function defaultProviderBaseSpec() {
  return [
    'openapi: 3.0.3',
    'info:',
    '  title: Customer API',
    '  version: 1.0.0',
    'paths:',
    '  /users/{id}:',
    '    get:',
    '      responses:',
    '        "200":',
    '          description: User response',
    '          content:',
    '            application/json:',
    '              schema:',
    '                type: object',
    '                required: [id, name, email]',
    '                properties:',
    '                  id:',
    '                    type: string',
    '                  name:',
    '                    type: string',
    '                  email:',
    '                    type: string',
    ''
  ].join('\n');
}

function defaultProviderBreakingSpec() {
  return [
    'openapi: 3.0.3',
    'info:',
    '  title: Customer API',
    '  version: 2.0.0',
    'paths:',
    '  /users/{id}:',
    '    get:',
    '      responses:',
    '        "200":',
    '          description: User response',
    '          content:',
    '            application/json:',
    '              schema:',
    '                type: object',
    '                required: [id, name, primaryEmail]',
    '                properties:',
    '                  id:',
    '                    type: string',
    '                  name:',
    '                    type: string',
    '                  primaryEmail:',
    '                    type: string',
    ''
  ].join('\n');
}

function defaultMockFile() {
  return [
    "import { getUser } from '../../lib/api';",
    '',
    'export async function CustomerPage({ id }: { id: string }) {',
    '  const user = await getUser(id);',
    '',
    '  console.log(user.email);',
    '',
    '  return <div>{user.name}</div>;',
    '}',
    ''
  ].join('\n');
}

function base64url(value: string | Buffer) {
  return Buffer.from(value).toString('base64url');
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function slugifyAppName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

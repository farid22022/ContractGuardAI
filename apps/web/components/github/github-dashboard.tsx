'use client';

import Link from 'next/link';
import { ExternalLink, GitBranch, GitPullRequest, Link2, RefreshCw, ShieldCheck, Unplug } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  useConnectGitHubRepository,
  useConnectMockGitHub,
  useDisconnectGitHub,
  useGitHubConnection,
  useGitHubPullRequests,
  useGitHubRepositories,
  useGitHubStatus,
  useStartGitHubConnection,
  useSyncGitHubRepositories
} from '@/hooks/use-github';
import { useProjects } from '@/hooks/use-projects';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { GitHubRepository, RepositoryRole } from '@/types';

export function GitHubDashboard() {
  const { data: status, isLoading: statusLoading } = useGitHubStatus();
  const { data: connection, isLoading: connectionLoading } = useGitHubConnection();
  const { data: repositories = [], isLoading: repositoriesLoading } = useGitHubRepositories();
  const { data: prs = [] } = useGitHubPullRequests();
  const connectMock = useConnectMockGitHub();
  const startConnection = useStartGitHubConnection();
  const sync = useSyncGitHubRepositories();
  const disconnect = useDisconnectGitHub();
  const [search, setSearch] = useState('');

  const filteredRepositories = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return repositories;
    }
    return repositories.filter((repository) =>
      [
        repository.fullName,
        repository.owner,
        repository.name,
        repository.language ?? '',
        repository.status
      ].some((value) => value.toLowerCase().includes(query))
    );
  }, [repositories, search]);

  const handleConnect = () => {
    if (status?.mode === 'mock') {
      connectMock.mutate();
      return;
    }
    startConnection.mutate();
  };

  if (statusLoading || connectionLoading) {
    return <LoadingPanel label="Loading GitHub integration..." />;
  }

  return (
    <div className="grid gap-5">
      <div className="rounded-[1.75rem] border border-line bg-paper p-5 shadow-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">GitHub workflow</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink">GitHub</h1>
          <p className="mt-1 text-sm text-muted">Repository connection, verified repair branches, draft pull requests, and CI tracking.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {connection ? (
            <>
              <Button
                icon={<RefreshCw className="h-4 w-4" aria-hidden />}
                onClick={() => sync.mutate()}
                disabled={sync.isPending}
              >
                Sync
              </Button>
              <Button
                variant="danger"
                icon={<Unplug className="h-4 w-4" aria-hidden />}
                onClick={() => disconnect.mutate()}
                disabled={disconnect.isPending}
              >
                Disconnect
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              icon={<Link2 className="h-4 w-4" aria-hidden />}
              onClick={handleConnect}
              disabled={connectMock.isPending || startConnection.isPending || !status?.configured}
            >
              Connect GitHub
            </Button>
          )}
        </div>
        </div>
      </div>

      {(connectMock.error || startConnection.error || sync.error || disconnect.error) && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-danger">
          {getErrorMessage(connectMock.error ?? startConnection.error ?? sync.error ?? disconnect.error, 'GitHub operation failed.')}
        </div>
      )}

      <section className="grid gap-3 md:grid-cols-4">
        <Metric label="Connection" value={connection?.status ?? (status?.configured ? 'READY' : 'NOT CONFIGURED')} tone={connection ? 'green' : status?.mocked ? 'amber' : 'neutral'} />
        <Metric label="Repositories" value={`${connection?._count?.repositories ?? repositories.length}`} tone="blue" />
        <Metric label="Open PRs" value={`${prs.filter((pr) => pr.state === 'DRAFT' || pr.state === 'OPEN').length}`} tone="purple" />
        <Metric label="Merge Boundary" value="MANUAL ONLY" tone="green" />
      </section>

      <section className="rounded-[1.5rem] border border-line bg-paper p-4 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Connection</h2>
            <p className="mt-1 text-sm text-muted">
              {connection
                ? `Connected as @${connection.githubUsername}. ContractGuard can access ${connection._count?.repositories ?? repositories.length} authorized repositories.`
                : status?.reason ?? 'Connect your GitHub account and choose repositories ContractGuard can monitor.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {connection && (
              <a
                className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold text-ink transition hover:-translate-y-0.5 hover:border-accent hover:text-accent"
                href="https://github.com/settings/installations"
                target="_blank"
                rel="noreferrer"
              >
                Manage GitHub Access
                <ExternalLink className="h-4 w-4" aria-hidden />
              </a>
            )}
            <StatusBadge tone={status?.mocked ? 'amber' : status?.configured ? 'green' : 'red'}>
              {status?.mocked ? 'MOCK MODE' : status?.configured ? 'CONFIGURED' : 'NOT CONFIGURED'}
            </StatusBadge>
          </div>
        </div>
      </section>

      <section className="rounded-[1.5rem] border border-line bg-paper shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Repositories</h2>
            <p className="mt-1 text-xs text-muted">Connect a GitHub repository to a ContractGuard project as a provider or consumer.</p>
          </div>
          <input
            className="h-10 w-full rounded-full border border-line bg-white px-4 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-orange-100 md:w-72"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search repositories"
            aria-label="Search repositories"
          />
        </div>
        <div className="grid gap-3 p-4">
          {repositoriesLoading ? (
            <LoadingPanel label="Loading repositories..." />
          ) : filteredRepositories.length > 0 ? (
            filteredRepositories.map((repository) => <RepositoryCard key={repository.id} repository={repository} />)
          ) : (
            <div className="rounded-[1.5rem] border border-dashed border-line bg-brand-offwhite p-6 text-sm text-muted">
              No repositories are available. Connect or sync GitHub to refresh repository access.
            </div>
          )}
        </div>
      </section>

      <section className="rounded-[1.5rem] border border-line bg-paper shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">ContractGuard Pull Requests</h2>
        </div>
        <div className="divide-y divide-line">
          {prs.length > 0 ? (
            prs.map((pr) => (
              <div key={pr.id} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={pr.state === 'MERGED' ? 'green' : pr.state === 'ERROR' ? 'red' : 'blue'}>{pr.state}</StatusBadge>
                    <Link href={`/repair-runs/${pr.repairRunId}`} className="font-medium text-ink hover:text-accent">
                      #{pr.githubPrNumber} {pr.title}
                    </Link>
                  </div>
                  <p className="mt-1 text-muted">
                    {pr.repository?.fullName} / {pr.headBranch} into {pr.baseBranch}
                  </p>
                </div>
                <a className="inline-flex items-center gap-1 font-medium text-accent" href={pr.url} target="_blank" rel="noreferrer">
                  GitHub
                  <ExternalLink className="h-4 w-4" aria-hidden />
                </a>
              </div>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-muted">No ContractGuard draft pull requests yet.</div>
          )}
        </div>
      </section>
    </div>
  );
}

function RepositoryCard({ repository }: { repository: GitHubRepository }) {
  const { data: projects = [] } = useProjects();
  const [projectId, setProjectId] = useState('');
  const [role, setRole] = useState<RepositoryRole>('CONSUMER');
  const connect = useConnectGitHubRepository(repository.id);
  const connectedProjects = repository.configurations?.map((config) => config.projectId) ?? [];

  return (
    <div className="grid gap-3 rounded-[1.5rem] border border-line bg-white p-4 shadow-panel md:grid-cols-[1fr_360px]">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <GitBranch className="h-4 w-4 text-accent" aria-hidden />
          <a className="font-medium text-ink hover:text-accent" href={repository.htmlUrl} target="_blank" rel="noreferrer">
            {repository.fullName}
          </a>
          <StatusBadge tone={repository.private ? 'amber' : 'green'}>{repository.visibility}</StatusBadge>
          <StatusBadge tone={repository.status === 'SYNCED' || repository.status === 'CONNECTED' ? 'green' : 'red'}>{repository.status}</StatusBadge>
        </div>
        <p className="mt-2 text-sm text-muted">{repository.description ?? 'No repository description.'}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted">
          <span>{repository.language ?? 'Unknown language'}</span>
          <span>Default branch: {repository.defaultBranch}</span>
          {repository.lastSyncedAt && <span>Synced {formatDate(repository.lastSyncedAt)}</span>}
        </div>
      </div>
      <div className="grid gap-2">
        <div className="grid gap-2 sm:grid-cols-[1fr_120px]">
          <select
            className="h-10 rounded-2xl border border-line bg-white px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-orange-100"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            aria-label="Project"
          >
            <option value="">Select project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          <select
            className="h-10 rounded-2xl border border-line bg-white px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-orange-100"
            value={role}
            onChange={(event) => setRole(event.target.value as RepositoryRole)}
            aria-label="Repository role"
          >
            <option value="CONSUMER">Consumer</option>
            <option value="PROVIDER">Provider</option>
            <option value="BOTH">Both</option>
          </select>
        </div>
        <Button
          variant="primary"
          disabled={!projectId || connect.isPending}
          icon={<ShieldCheck className="h-4 w-4" aria-hidden />}
          onClick={() => connect.mutate({
            projectId,
            role,
            baseBranch: repository.defaultBranch,
            packageManager: repository.language === 'TypeScript' ? 'pnpm' : undefined
          })}
        >
          Connect Repository
        </Button>
        {connectedProjects.length > 0 && (
          <p className="text-xs text-muted">Connected to {connectedProjects.length} project configuration{connectedProjects.length === 1 ? '' : 's'}.</p>
        )}
        {connect.error && <p className="text-xs text-danger">{getErrorMessage(connect.error, 'Repository connection failed.')}</p>}
      </div>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: 'neutral' | 'blue' | 'green' | 'amber' | 'red' | 'purple' }) {
  return (
    <div className="rounded-[1.5rem] border border-line bg-paper p-4 shadow-panel">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
        <StatusBadge tone={tone}>{value}</StatusBadge>
      </div>
      <p className="mt-3 text-sm text-muted">
        {label === 'Merge Boundary'
          ? 'ContractGuard creates draft PRs only.'
          : 'ContractGuard uses a secure GitHub App to access only the repositories you authorize.'}
      </p>
    </div>
  );
}

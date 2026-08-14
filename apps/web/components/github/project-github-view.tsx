'use client';

import Link from 'next/link';
import { ArrowLeft, ExternalLink, GitPullRequest } from 'lucide-react';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useGitHubPullRequests, useProjectGitHubSummary } from '@/hooks/use-github';
import { formatDate } from '@/lib/utils';

export function ProjectGitHubView({ projectId }: { projectId: string }) {
  const { data: summary, isLoading, isError } = useProjectGitHubSummary(projectId);
  const { data: pullRequests = [] } = useGitHubPullRequests();
  const projectPullRequests = pullRequests.filter((pr) => pr.repairRun?.projectId === projectId);

  if (isLoading) {
    return <LoadingPanel label="Loading project GitHub status..." />;
  }

  if (isError || !summary) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Project GitHub status could not be loaded.
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div>
        <Link href={`/projects/${projectId}`} className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Project
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-ink">GitHub</h1>
        <p className="mt-1 text-sm text-zinc-600">Repository connection and draft PR status for this project.</p>
      </div>

      <section className="grid gap-3 md:grid-cols-4">
        <Metric label="Connection" value={summary.connected ? 'CONNECTED' : 'NOT CONNECTED'} tone={summary.connected ? 'green' : 'red'} />
        <Metric label="Repositories" value={`${summary.repositories.length}`} tone="blue" />
        <Metric label="Open PRs" value={`${summary.openContractGuardPrs}`} tone="purple" />
        <Metric label="Verified Repairs" value={`${summary.verifiedRepairs}`} tone="green" />
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Connected Repositories</h2>
        </div>
        <div className="divide-y divide-line">
          {summary.repositories.length > 0 ? (
            summary.repositories.map((repository) => (
              <div key={repository.id} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{repository.fullName}</span>
                    <StatusBadge tone={repository.private ? 'amber' : 'green'}>{repository.visibility}</StatusBadge>
                    <StatusBadge tone="blue">{repository.defaultBranch}</StatusBadge>
                  </div>
                  <p className="mt-1 text-zinc-600">{repository.language ?? 'Unknown language'}</p>
                </div>
                <a className="inline-flex items-center gap-1 font-medium text-accent" href={repository.htmlUrl} target="_blank" rel="noreferrer">
                  GitHub
                  <ExternalLink className="h-4 w-4" aria-hidden />
                </a>
              </div>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-zinc-600">
              No GitHub repository is connected to this project yet.
            </div>
          )}
        </div>
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Draft Pull Requests</h2>
        </div>
        <div className="divide-y divide-line">
          {projectPullRequests.length > 0 ? (
            projectPullRequests.map((pr) => (
              <div key={pr.id} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <GitPullRequest className="h-4 w-4 text-zinc-500" aria-hidden />
                    <Link className="font-medium text-ink hover:text-accent" href={`/repair-runs/${pr.repairRunId}`}>
                      #{pr.githubPrNumber} {pr.title}
                    </Link>
                    <StatusBadge tone={pr.state === 'MERGED' ? 'green' : pr.state === 'ERROR' ? 'red' : 'blue'}>{pr.state}</StatusBadge>
                  </div>
                  <p className="mt-1 text-zinc-600">
                    {pr.repository?.fullName} / {pr.headBranch} / {formatDate(pr.createdAt)}
                  </p>
                  {pr.checks && pr.checks.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {pr.checks.map((check) => (
                        <StatusBadge key={check.id} tone={check.conclusion === 'SUCCESS' ? 'green' : check.conclusion === 'FAILURE' ? 'red' : 'amber'}>
                          {check.checkName}: {check.conclusion}
                        </StatusBadge>
                      ))}
                    </div>
                  )}
                </div>
                <a className="inline-flex items-center gap-1 font-medium text-accent" href={pr.url} target="_blank" rel="noreferrer">
                  PR
                  <ExternalLink className="h-4 w-4" aria-hidden />
                </a>
              </div>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-zinc-600">
              No ContractGuard draft PRs have been created for this project.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: 'blue' | 'green' | 'purple' | 'red' }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <div className="mt-2">
        <StatusBadge tone={tone}>{value}</StatusBadge>
      </div>
    </div>
  );
}

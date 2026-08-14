'use client';

import Link from 'next/link';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useGitHubPullRequests } from '@/hooks/use-github';
import { formatDate } from '@/lib/utils';

export function GitHubPullRequestDetail({ pullRequestId }: { pullRequestId: string }) {
  const { data: pullRequests = [], isLoading } = useGitHubPullRequests();
  const pr = pullRequests.find((item) => item.id === pullRequestId);

  if (isLoading) {
    return <LoadingPanel label="Loading pull request..." />;
  }

  if (!pr) {
    return <div className="rounded-lg border border-line bg-white p-4 text-sm text-zinc-600">Pull request not found.</div>;
  }

  return (
    <div className="grid gap-5">
      <div>
        <Link href="/pull-requests" className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Pull requests
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-ink">#{pr.githubPrNumber} {pr.title}</h1>
            <p className="mt-1 text-sm text-zinc-600">{pr.repository?.fullName} / {formatDate(pr.createdAt)}</p>
          </div>
          <StatusBadge tone={pr.state === 'MERGED' ? 'green' : pr.state === 'ERROR' ? 'red' : 'blue'}>{pr.state}</StatusBadge>
        </div>
      </div>

      <section className="grid gap-3 md:grid-cols-4">
        <Metric label="Base" value={pr.baseBranch} />
        <Metric label="Head" value={pr.headBranch} />
        <Metric label="Draft" value={pr.draft ? 'YES' : 'NO'} />
        <Metric label="Merge" value={pr.mergeState ?? 'unknown'} />
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Checks</h2>
        </div>
        <div className="grid gap-2 p-4">
          {(pr.checks ?? []).length > 0 ? (
            pr.checks?.map((check) => (
              <div key={check.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-sm">
                <span className="font-medium text-ink">{check.checkName}</span>
                <StatusBadge tone={check.conclusion === 'SUCCESS' ? 'green' : check.conclusion === 'FAILURE' ? 'red' : 'amber'}>
                  {check.status} / {check.conclusion}
                </StatusBadge>
              </div>
            ))
          ) : (
            <p className="text-sm text-zinc-600">No checks have been reported yet.</p>
          )}
        </div>
      </section>

      <a className="inline-flex items-center gap-1 text-sm font-medium text-accent" href={pr.url} target="_blank" rel="noreferrer">
        Open on GitHub
        <ExternalLink className="h-4 w-4" aria-hidden />
      </a>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <p className="mt-2 text-sm font-medium text-ink">{value}</p>
    </div>
  );
}

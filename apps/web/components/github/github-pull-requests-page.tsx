'use client';

import Link from 'next/link';
import { ExternalLink, GitPullRequest } from 'lucide-react';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useGitHubPullRequests } from '@/hooks/use-github';
import { formatDate } from '@/lib/utils';

export function GitHubPullRequestsPage() {
  const { data: pullRequests = [], isLoading } = useGitHubPullRequests();

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Pull Requests</h1>
        <p className="mt-1 text-sm text-zinc-600">Draft pull requests created by ContractGuard for developer review.</p>
      </div>
      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="divide-y divide-line">
          {isLoading ? (
            <LoadingPanel label="Loading pull requests..." />
          ) : pullRequests.length > 0 ? (
            pullRequests.map((pr) => (
              <div key={pr.id} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <GitPullRequest className="h-4 w-4 text-zinc-500" aria-hidden />
                    <Link href={`/pull-requests/${pr.id}`} className="font-medium text-ink hover:text-accent">
                      #{pr.githubPrNumber} {pr.title}
                    </Link>
                    <StatusBadge tone={pr.state === 'MERGED' ? 'green' : pr.state === 'ERROR' ? 'red' : 'blue'}>{pr.state}</StatusBadge>
                  </div>
                  <p className="mt-1 text-zinc-600">
                    {pr.repository?.fullName} / {pr.headBranch} into {pr.baseBranch} / {formatDate(pr.createdAt)}
                  </p>
                </div>
                <a className="inline-flex items-center gap-1 font-medium text-accent" href={pr.url} target="_blank" rel="noreferrer">
                  GitHub
                  <ExternalLink className="h-4 w-4" aria-hidden />
                </a>
              </div>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-zinc-600">No draft pull requests have been created yet.</div>
          )}
        </div>
      </section>
    </div>
  );
}

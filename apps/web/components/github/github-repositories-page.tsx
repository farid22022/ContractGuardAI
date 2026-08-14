'use client';

import Link from 'next/link';
import { GitBranch, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useGitHubRepositories, useSyncGitHubRepositories } from '@/hooks/use-github';
import { formatDate } from '@/lib/utils';

export function GitHubRepositoriesPage() {
  const { data: repositories = [], isLoading } = useGitHubRepositories();
  const sync = useSyncGitHubRepositories();

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">GitHub Repositories</h1>
          <p className="mt-1 text-sm text-zinc-600">Provider and consumer repositories available to ContractGuard.</p>
        </div>
        <Button icon={<RefreshCw className="h-4 w-4" aria-hidden />} onClick={() => sync.mutate()} disabled={sync.isPending}>
          Sync
        </Button>
      </div>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="divide-y divide-line">
          {isLoading ? (
            <LoadingPanel label="Loading repositories..." />
          ) : repositories.length > 0 ? (
            repositories.map((repository) => (
              <Link
                key={repository.id}
                href={`/github/repositories/${repository.id}`}
                className="grid gap-2 px-4 py-3 text-sm transition hover:bg-zinc-50 md:grid-cols-[1fr_auto]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <GitBranch className="h-4 w-4 text-zinc-500" aria-hidden />
                    <span className="font-medium text-ink">{repository.fullName}</span>
                    <StatusBadge tone={repository.private ? 'amber' : 'green'}>{repository.visibility}</StatusBadge>
                    <StatusBadge tone="blue">{repository.defaultBranch}</StatusBadge>
                  </div>
                  <p className="mt-1 text-zinc-600">{repository.description ?? 'No repository description.'}</p>
                </div>
                <div className="text-zinc-500">
                  {repository.lastSyncedAt ? formatDate(repository.lastSyncedAt) : repository.status}
                </div>
              </Link>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-zinc-600">No repositories are connected yet.</div>
          )}
        </div>
      </section>
    </div>
  );
}

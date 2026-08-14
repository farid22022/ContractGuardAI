'use client';

import Link from 'next/link';
import { GitCompareArrows } from 'lucide-react';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useGitHubAnalyses } from '@/hooks/use-github';
import { formatDate } from '@/lib/utils';

export function GitHubAnalysisList() {
  const { data: analyses = [], isLoading } = useGitHubAnalyses();

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-ink">GitHub Analysis</h1>
        <p className="mt-1 text-sm text-zinc-600">Repository comparisons, consumer impacts, and repair proposals.</p>
      </div>
      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="divide-y divide-line">
          {isLoading ? (
            <LoadingPanel label="Loading analyses..." />
          ) : analyses.length > 0 ? (
            analyses.map((analysis) => (
              <Link
                key={analysis.id}
                href={`/github/analysis/${analysis.id}`}
                className="grid gap-2 px-4 py-3 text-sm transition hover:bg-zinc-50 md:grid-cols-[1fr_auto]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <GitCompareArrows className="h-4 w-4 text-zinc-500" aria-hidden />
                    <span className="font-medium text-ink">{analysis.providerRepository?.fullName ?? analysis.providerRepositoryId}</span>
                    <StatusBadge tone={analysis.status === 'COMPLETED' ? 'green' : analysis.status === 'FAILED' ? 'red' : 'blue'}>{analysis.status}</StatusBadge>
                  </div>
                  <p className="mt-1 text-zinc-600">{analysis.summary ?? 'Analysis queued.'}</p>
                </div>
                <div className="text-zinc-500">{formatDate(analysis.createdAt)}</div>
              </Link>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-zinc-600">No GitHub analyses have been started yet.</div>
          )}
        </div>
      </section>
    </div>
  );
}

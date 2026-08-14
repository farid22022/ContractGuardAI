'use client';

import Link from 'next/link';
import { ArrowLeft, GitCompareArrows } from 'lucide-react';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useProjectGitHubAnalyses } from '@/hooks/use-github';
import { formatDate } from '@/lib/utils';

export function ProjectAnalysisList({ projectId }: { projectId: string }) {
  const { data: analyses = [], isLoading } = useProjectGitHubAnalyses(projectId);

  if (isLoading) {
    return <LoadingPanel label="Loading analyses..." />;
  }

  return (
    <div className="grid gap-5">
      <div>
        <Link href={`/projects/${projectId}`} className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Project
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-ink">Project Analyses</h1>
        <p className="mt-1 text-sm text-zinc-600">Analysis history for this project.</p>
      </div>
      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="divide-y divide-line">
          {analyses.length > 0 ? (
            analyses.map((analysis) => (
              <Link key={analysis.id} href={`/analyses/${analysis.id}`} className="grid gap-2 px-4 py-3 text-sm hover:bg-zinc-50 md:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <GitCompareArrows className="h-4 w-4 text-zinc-500" aria-hidden />
                    <span className="font-medium text-ink">{analysis.providerRepository?.fullName ?? analysis.id}</span>
                    <StatusBadge tone={analysis.status === 'COMPLETED' ? 'green' : analysis.status === 'FAILED' ? 'red' : 'blue'}>{analysis.status}</StatusBadge>
                  </div>
                  <p className="mt-1 text-zinc-600">{analysis.summary ?? 'Analysis queued.'}</p>
                </div>
                <span className="text-zinc-500">{formatDate(analysis.createdAt)}</span>
              </Link>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-zinc-600">No analyses have been run for this project yet.</div>
          )}
        </div>
      </section>
    </div>
  );
}

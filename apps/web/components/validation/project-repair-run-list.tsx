'use client';

import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useProjectRepairRuns } from '@/hooks/use-validation';
import { formatDate } from '@/lib/utils';

export function ProjectRepairRunList({ projectId }: { projectId: string }) {
  const { data: runs, isLoading, isError } = useProjectRepairRuns(projectId);

  if (isLoading) {
    return <LoadingPanel label="Loading project repair history..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Project repair history could not be loaded.
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Project Repairs</h1>
        <p className="mt-1 text-sm text-zinc-600">Approved repair validations for this project.</p>
      </div>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        {runs && runs.length > 0 ? (
          <div className="divide-y divide-line">
            {runs.map((run) => (
              <Link
                key={run.id}
                href={`/repair-runs/${run.id}`}
                className="grid gap-3 px-4 py-4 text-sm hover:bg-zinc-50 lg:grid-cols-[1fr_auto]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-zinc-500" aria-hidden />
                    <span className="font-medium text-ink">{run.repairProposal?.title ?? run.id}</span>
                    <StatusBadge tone={run.status === 'COMPLETED' ? 'green' : run.status === 'FAILED' ? 'red' : 'blue'}>
                      {run.repairVerification?.status ?? run.status}
                    </StatusBadge>
                  </div>
                  <p className="mt-2 text-zinc-600">
                    {run.consumer?.name ?? 'Consumer'} / {run.repairProposal?.originalFilePath ?? 'file'}
                  </p>
                </div>
                <span className="self-center text-zinc-500">{formatDate(run.createdAt)}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="px-4 py-8 text-sm text-zinc-600">No repair validations for this project yet.</div>
        )}
      </section>
    </div>
  );
}

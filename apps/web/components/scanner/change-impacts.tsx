'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { LoadingPanel } from '@/components/ui/loading';
import { useChangeImpacts } from '@/hooks/use-scanner';
import { ImpactList } from './impact-list';

export function ChangeImpacts({ changeId }: { changeId: string }) {
  const { data: impacts, isLoading, isError } = useChangeImpacts(changeId);

  if (isLoading) {
    return <LoadingPanel label="Loading impacts..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Impacts could not be loaded.
      </div>
    );
  }

  const first = impacts?.[0];

  return (
    <div className="grid gap-5">
      <div>
        <Link
          href={first?.contractChange.contractId ? `/projects/${first.contractChange.contract?.provider.projectId}/contracts/${first.contractChange.contractId}` : '/contracts'}
          className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Contract Change
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-ink">Consumer Impact</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Potentially affected source usages linked to this contract change.
        </p>
      </div>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Affected Consumer Code</h2>
        </div>
        <ImpactList impacts={impacts ?? []} />
      </section>
    </div>
  );
}

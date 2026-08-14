'use client';

import Link from 'next/link';
import { CheckCircle2, ClipboardList, Search, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useDockerStatus, useRepairRuns } from '@/hooks/use-validation';
import { formatDate } from '@/lib/utils';
import { RepairRun } from '@/types';

export function RepairRunList() {
  const { data: runs, isLoading, isError } = useRepairRuns();
  const { data: dockerStatus } = useDockerStatus();
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    return (runs ?? []).filter((run) => {
      const matchesFilter =
        filter === 'ALL' ||
        (filter === 'VERIFIED' && run.repairVerification?.status === 'VERIFIED') ||
        (filter === 'FAILED' && (run.status === 'FAILED' || run.repairVerification?.status === 'FAILED')) ||
        (filter === 'PARTIAL' && run.repairVerification?.status === 'PARTIALLY_VERIFIED') ||
        (filter === 'PENDING' && isActiveRun(run));
      const text = [
        run.id,
        run.repairProposal?.title,
        run.consumer?.name,
        run.repairProposal?.originalFilePath,
        run.repairProposal?.impact?.endpoint,
        run.repairProposal?.impact?.propertyPath
      ].join(' ').toLowerCase();
      return matchesFilter && text.includes(search.toLowerCase());
    });
  }, [filter, runs, search]);

  if (isLoading) {
    return <LoadingPanel label="Loading validation runs..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Validation runs could not be loaded.
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="rounded-[1.75rem] border border-line bg-paper p-5 shadow-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Validation pipeline</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink">Validation</h1>
          <p className="mt-1 text-sm text-muted">Approved repairs are applied in isolated workspaces and validated in Docker.</p>
        </div>
        <div className="rounded-2xl border border-line bg-brand-offwhite px-4 py-3 text-sm text-muted shadow-panel">
          Docker: {dockerStatus?.available ? (
            <span className="font-medium text-green-700">{dockerStatus.mocked ? 'Mock ready' : dockerStatus.version}</span>
          ) : (
            <span className="font-medium text-danger">{dockerStatus?.reason ?? 'Unavailable'}</span>
          )}
        </div>
        </div>
      </div>

      <section className="rounded-[1.5rem] border border-line bg-paper p-4 shadow-panel">
        <div className="flex flex-wrap gap-2">
          {['ALL', 'PENDING', 'VERIFIED', 'PARTIAL', 'FAILED'].map((item) => (
            <button
              key={item}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${filter === item ? 'border-accent bg-brand-orange-soft text-accent' : 'border-line text-muted hover:bg-brand-orange-soft hover:text-accent'}`}
              onClick={() => setFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="relative mt-3 max-w-xl">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            className="h-11 w-full rounded-full border border-line bg-white pl-10 pr-4 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-orange-100"
            placeholder="Search by consumer, file, endpoint, property, or repair ID"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </section>

      <section className="rounded-[1.5rem] border border-line bg-paper shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Repair Runs</h2>
        </div>
        {filtered.length > 0 ? (
          <div className="divide-y divide-line">
            {filtered.map((run) => (
              <Link
                key={run.id}
                href={`/repair-runs/${run.id}`}
                className="grid gap-3 px-4 py-4 text-sm hover:bg-brand-orange-soft lg:grid-cols-[1fr_auto]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-accent" aria-hidden />
                    <span className="font-medium text-ink">{run.repairProposal?.title ?? run.id}</span>
                    <StatusBadge tone={runTone(run)}>{run.repairVerification?.status ?? run.status}</StatusBadge>
                    {run.patchApplication?.status === 'APPLIED' && <StatusBadge tone="green">Patch Applied</StatusBadge>}
                  </div>
                  <p className="mt-2 text-muted">
                    {run.consumer?.name ?? 'Consumer'} / {run.repairProposal?.originalFilePath ?? 'file'} / {formatDate(run.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-muted">
                  {run.repairVerification?.status === 'VERIFIED' ? (
                    <CheckCircle2 className="h-4 w-4 text-green-600" aria-hidden />
                  ) : run.repairVerification?.status === 'FAILED' || run.status === 'FAILED' ? (
                    <XCircle className="h-4 w-4 text-danger" aria-hidden />
                  ) : null}
                  <span>{run.repairVerification?.score ?? 0}%</span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="px-4 py-8 text-sm text-muted">No validation runs match this view.</div>
        )}
      </section>
    </div>
  );
}

function isActiveRun(run: RepairRun) {
  return ['PENDING', 'PREPARING', 'PATCHING', 'INSTALLING', 'TYPECHECKING', 'LINTING', 'TESTING', 'BUILDING', 'CONTRACT_TESTING', 'PACT_TESTING', 'SCANNING', 'VERIFYING'].includes(run.status);
}

function runTone(run: RepairRun) {
  if (run.repairVerification?.status === 'VERIFIED' || run.status === 'COMPLETED') {
    return 'green' as const;
  }
  if (run.repairVerification?.status === 'PARTIALLY_VERIFIED') {
    return 'amber' as const;
  }
  if (run.status === 'FAILED' || run.status === 'TIMEOUT' || run.status === 'CANCELLED' || run.status === 'CLEANUP_FAILED') {
    return 'red' as const;
  }
  return 'blue' as const;
}

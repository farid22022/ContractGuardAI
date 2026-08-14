'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { SeverityBadge } from '@/components/contracts/change-badges';
import { ValuePreview } from '@/components/contracts/value-preview';
import { SourceSnippet } from '@/components/scanner/source-snippet';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useBreakingChange } from '@/hooks/use-github';

export function BreakingChangeDetail({ changeId }: { changeId: string }) {
  const { data: change, isLoading, isError } = useBreakingChange(changeId);

  if (isLoading) {
    return <LoadingPanel label="Loading breaking change..." />;
  }

  if (isError || !change) {
    return <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">Breaking change could not be loaded.</div>;
  }

  return (
    <div className="grid gap-5">
      <div>
        <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Dashboard
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-ink">{change.summary}</h1>
        <p className="mt-1 text-sm text-zinc-600">{change.description}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <SeverityBadge severity={change.severity} />
          <StatusBadge tone={change.breaking ? 'red' : 'green'}>{change.breaking ? 'BREAKING' : 'COMPATIBLE'}</StatusBadge>
          <StatusBadge>{change.changeType}</StatusBadge>
        </div>
      </div>

      <section className="grid gap-3 md:grid-cols-3">
        <Info label="Endpoint" value={change.method && change.path ? `${change.method} ${change.path}` : 'Schema change'} />
        <Info label="Contract" value={change.contract?.name ?? 'Contract'} />
        <Info label="Provider" value={change.contract?.provider?.name ?? 'Provider'} />
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <ValuePreview label="Removed or old value" value={change.oldValue} />
        <ValuePreview label="Added or new value" value={change.newValue} />
      </section>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Why This Is Breaking</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          This contract change is marked breaking because registered consumer code depends on the changed API shape.
          ContractGuard found direct usage in consumer source and created repair context from that evidence.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Affected Consumers</h2>
        </div>
        <div className="grid gap-3 p-4">
          {change.impacts && change.impacts.length > 0 ? (
            change.impacts.map((impact) => (
              <div key={impact.id} className="grid gap-3 rounded-md border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-ink">{impact.consumer?.name ?? 'Consumer'}</span>
                  <StatusBadge tone="blue">{impact.filePath}:{impact.lineNumber}</StatusBadge>
                </div>
                <SourceSnippet
                  filePath={impact.filePath}
                  lineNumber={impact.lineNumber}
                  snippet={impact.snippet}
                  highlight={impact.propertyPath ?? undefined}
                />
              </div>
            ))
          ) : (
            <p className="text-sm text-zinc-600">No consumer impact is attached to this change yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <p className="mt-2 text-sm font-medium text-ink">{value}</p>
    </div>
  );
}

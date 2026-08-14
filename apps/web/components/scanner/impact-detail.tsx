'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BreakingBadge, SeverityBadge } from '@/components/contracts/change-badges';
import { ValuePreview } from '@/components/contracts/value-preview';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useImpact, useUpdateImpactStatus } from '@/hooks/use-scanner';
import { formatDate } from '@/lib/utils';
import { ImpactStatus } from '@/types';
import { ImpactAiPanel } from '@/components/repairs/impact-ai-panel';
import { ConfidenceBadge } from './confidence-badge';
import { SourceSnippet } from './source-snippet';

export function ImpactDetail({ impactId }: { impactId: string }) {
  const { data: impact, isLoading, isError } = useImpact(impactId);
  const updateStatus = useUpdateImpactStatus(impactId);

  if (isLoading) {
    return <LoadingPanel label="Loading impact..." />;
  }

  if (isError || !impact) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Impact could not be loaded.
      </div>
    );
  }

  const change = impact.contractChange;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={impact.consumer ? `/projects/${impact.consumer.projectId}/consumers/${impact.consumerId}` : '/consumers'} className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Consumer Impacts
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-ink">Potentially Affected Consumer Code</h1>
          <p className="mt-1 text-sm text-zinc-600">{impact.message}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <ConfidenceBadge confidence={impact.confidence} />
            <StatusBadge tone={impact.status === 'OPEN' ? 'red' : impact.status === 'REVIEWED' ? 'green' : 'amber'}>
              {impact.status}
            </StatusBadge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['OPEN', 'REVIEWED', 'FALSE_POSITIVE'] satisfies ImpactStatus[]).map((status) => (
            <Button
              key={status}
              variant={status === 'REVIEWED' ? 'primary' : 'secondary'}
              disabled={updateStatus.isPending || impact.status === status}
              onClick={() => updateStatus.mutate(status)}
            >
              {status}
            </Button>
          ))}
        </div>
      </div>

      <section className="grid gap-3 rounded-lg border border-line bg-white p-4 shadow-panel sm:grid-cols-2 xl:grid-cols-4">
        <Info label="Consumer" value={impact.consumer?.name ?? 'Consumer'} />
        <Info label="Endpoint" value={impact.httpMethod && impact.endpoint ? `${impact.httpMethod} ${impact.endpoint}` : 'Dynamic endpoint'} />
        <Info label="Property" value={impact.propertyPath ?? 'Endpoint call'} />
        <Info label="Created" value={formatDate(impact.createdAt)} />
      </section>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Static Analysis</h2>
        <div className="mt-3 grid gap-3 text-sm text-zinc-600 md:grid-cols-3">
          <Info label="Detected By" value="TypeScript source scan" />
          <Info label="Static Confidence" value={impact.confidence} />
          <Info label="Status" value={impact.status} />
        </div>
      </section>

      <SourceSnippet
        filePath={impact.filePath}
        lineNumber={impact.lineNumber}
        snippet={impact.snippet}
        highlight={impact.propertyPath ?? undefined}
      />

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Linked Contract Change</h2>
        <div className="mt-3 grid gap-3 text-sm text-zinc-600">
          <div className="flex flex-wrap gap-2">
            <SeverityBadge severity={change.severity} />
            <BreakingBadge breaking={change.breaking} />
            <StatusBadge>{change.changeType}</StatusBadge>
          </div>
          <p className="font-medium text-ink">{change.summary}</p>
          <p>{change.description}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <ValuePreview label="Old value" value={change.oldValue} />
            <ValuePreview label="New value" value={change.newValue} />
          </div>
        </div>
      </section>

      <ImpactAiPanel impactId={impact.id} />
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <p className="mt-1 font-medium text-ink">{value}</p>
    </div>
  );
}

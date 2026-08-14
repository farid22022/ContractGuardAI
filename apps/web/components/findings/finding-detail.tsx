'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BreakingBadge, SeverityBadge } from '@/components/contracts/change-badges';
import { ValuePreview } from '@/components/contracts/value-preview';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useFinding, useUpdateFindingStatus } from '@/hooks/use-findings';
import { useChangeImpacts } from '@/hooks/use-scanner';
import { formatDate } from '@/lib/utils';
import { FindingStatus } from '@/types';
import { ImpactList } from '@/components/scanner/impact-list';

export function FindingDetail({ findingId }: { findingId: string }) {
  const { data: finding, isLoading, isError } = useFinding(findingId);
  const updateStatus = useUpdateFindingStatus(findingId);
  const impacts = useChangeImpacts(finding?.contractChange?.id ?? '');

  if (isLoading) {
    return <LoadingPanel label="Loading finding..." />;
  }

  if (isError || !finding) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Finding could not be loaded.
      </div>
    );
  }

  const change = finding.contractChange;
  const contract = change.contract;
  const provider = contract?.provider;
  const project = provider?.project ?? finding.project;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/findings" className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Findings
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-ink">{finding.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <SeverityBadge severity={finding.severity} />
            <BreakingBadge breaking={change.breaking} />
            <StatusBadge tone={finding.status === 'OPEN' ? 'red' : finding.status === 'RESOLVED' ? 'green' : 'amber'}>
              {finding.status}
            </StatusBadge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['OPEN', 'RESOLVED', 'IGNORED'] satisfies FindingStatus[]).map((status) => (
            <Button
              key={status}
              variant={status === 'RESOLVED' ? 'primary' : 'secondary'}
              disabled={updateStatus.isPending || finding.status === status}
              onClick={() => updateStatus.mutate(status)}
            >
              {status}
            </Button>
          ))}
        </div>
      </div>

      <section className="grid gap-3 rounded-lg border border-line bg-white p-4 shadow-panel sm:grid-cols-2 xl:grid-cols-4">
        <Info label="Project" value={project?.name ?? 'Project'} />
        <Info label="Provider" value={provider?.name ?? 'API provider'} />
        <Info label="Contract" value={contract?.name ?? 'Contract'} />
        <Info label="Versions" value={`${change.oldVersion?.versionLabel ?? 'old'} to ${change.newVersion?.versionLabel ?? 'new'}`} />
      </section>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Contract Change</h2>
        <div className="mt-3 grid gap-3 text-sm text-zinc-600">
          <Info label="Change type" value={change.changeType} />
          <Info label="Endpoint" value={change.method && change.path ? `${change.method} ${change.path}` : 'Schema-level change'} />
          <Info label="Created" value={formatDate(finding.createdAt)} />
          <p>{finding.description}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <ValuePreview label="Old value" value={change.oldValue} />
            <ValuePreview label="New value" value={change.newValue} />
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Future Repair</h2>
        <p className="mt-2 text-sm text-zinc-600">
          AI-assisted repair will be available in a future phase.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Consumer Impact</h2>
        </div>
        <ImpactList impacts={impacts.data ?? []} />
      </section>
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

'use client';

import { useMemo, useState } from 'react';
import { GitCompareArrows, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/field';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useCompareContract, useContract, useContractVersions } from '@/hooks/use-contracts';
import { getErrorMessage } from '@/lib/api';
import { ChangeSeverity, ComparisonResult, ContractChange } from '@/types';
import { BreakingBadge, ChangeIcon, SeverityBadge } from './change-badges';
import { ValuePreview } from './value-preview';

type Filter = 'all' | 'breaking' | 'nonBreaking' | ChangeSeverity;

export function ContractCompare({ contractId }: { projectId: string; contractId: string }) {
  const { data: contract, isLoading: contractLoading } = useContract(contractId);
  const { data: versions, isLoading: versionsLoading } = useContractVersions(contractId);
  const compareContract = useCompareContract(contractId);
  const [oldVersionId, setOldVersionId] = useState('');
  const [newVersionId, setNewVersionId] = useState('');
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);

  const sortedVersions = useMemo(
    () => [...(versions ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [versions]
  );

  if (contractLoading || versionsLoading) {
    return <LoadingPanel label="Loading contract versions..." />;
  }

  const effectiveOld = oldVersionId || sortedVersions[0]?.id || '';
  const effectiveNew = newVersionId || sortedVersions[1]?.id || '';

  async function compare() {
    setError(null);
    if (!effectiveOld || !effectiveNew) {
      setError('Upload at least two versions before comparing.');
      return;
    }
    if (effectiveOld === effectiveNew) {
      setError('Select two different versions.');
      return;
    }

    try {
      const comparison = await compareContract.mutateAsync({
        oldVersionId: effectiveOld,
        newVersionId: effectiveNew
      });
      setResult(comparison);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Comparison could not be completed.'));
    }
  }

  const changes = filterChanges(result?.changes ?? [], filter);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Compare Contracts</h1>
          <p className="mt-1 text-sm text-zinc-600">
            {contract?.name ?? 'Contract'} deterministic OpenAPI compatibility analysis.
          </p>
        </div>
      </div>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <SelectField label="Old Version" value={effectiveOld} onChange={(event) => setOldVersionId(event.target.value)}>
            {sortedVersions.map((version) => (
              <option key={version.id} value={version.id}>
                {version.versionLabel} · OpenAPI {version.openapiVersion}
              </option>
            ))}
          </SelectField>
          <SelectField label="New Version" value={effectiveNew} onChange={(event) => setNewVersionId(event.target.value)}>
            {sortedVersions.map((version) => (
              <option key={version.id} value={version.id}>
                {version.versionLabel} · OpenAPI {version.openapiVersion}
              </option>
            ))}
          </SelectField>
          <Button
            variant="primary"
            icon={compareContract.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <GitCompareArrows className="h-4 w-4" aria-hidden />}
            disabled={compareContract.isPending || sortedVersions.length < 2}
            onClick={compare}
          >
            {compareContract.isPending ? 'Comparing...' : 'Compare Contracts'}
          </Button>
        </div>
        {error ? (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-danger">
            {error}
          </div>
        ) : null}
        {sortedVersions.length < 2 ? (
          <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Upload another version to compare API changes.
          </div>
        ) : null}
      </section>

      {result ? (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <Summary label="Total Changes" value={result.totalChanges} />
            <Summary label="Breaking Changes" value={result.breakingChanges} tone="red" />
            <Summary label="Non-Breaking Changes" value={result.nonBreakingChanges} tone="green" />
          </section>

          <section className="rounded-lg border border-line bg-white shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">Contract Diff</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  {result.oldVersion} to {result.newVersion}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['all', 'breaking', 'nonBreaking', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as Filter[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${filter === item ? 'border-accent bg-blue-50 text-accent' : 'border-line bg-white text-zinc-600'}`}
                    onClick={() => setFilter(item)}
                  >
                    {filterLabel(item)}
                  </button>
                ))}
              </div>
            </div>

            {changes.length > 0 ? (
              <div className="divide-y divide-line">
                {changes.map((change) => (
                  <ChangeRow key={change.id} change={change} />
                ))}
              </div>
            ) : (
              <div className="px-4 py-8 text-center text-sm text-zinc-600">
                No changes match the selected filter.
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

function Summary({ label, value, tone }: { label: string; value: number; tone?: 'red' | 'green' }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-sm font-medium text-zinc-600">{label}</p>
      <p className={`mt-3 text-3xl font-semibold ${tone === 'red' ? 'text-danger' : tone === 'green' ? 'text-emerald-700' : 'text-ink'}`}>{value}</p>
    </div>
  );
}

function ChangeRow({ change }: { change: ContractChange }) {
  return (
    <details className="group px-4 py-3">
      <summary className="flex cursor-pointer list-none items-start gap-3">
        <ChangeIcon severity={change.severity} />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-ink">{change.summary}</span>
          <span className="mt-2 flex flex-wrap gap-2">
            <BreakingBadge breaking={change.breaking} />
            <SeverityBadge severity={change.severity} />
            <StatusBadge>{change.changeType}</StatusBadge>
            {change.method && change.path ? <StatusBadge>{`${change.method} ${change.path}`}</StatusBadge> : null}
          </span>
        </span>
      </summary>
      <div className="mt-3 grid gap-3 text-sm text-zinc-600">
        <p>{change.description}</p>
        <div className="grid gap-3 md:grid-cols-2">
          <ValuePreview label="Old value" value={change.oldValue} />
          <ValuePreview label="New value" value={change.newValue} />
        </div>
      </div>
    </details>
  );
}

function filterChanges(changes: ContractChange[], filter: Filter) {
  if (filter === 'breaking') {
    return changes.filter((change) => change.breaking);
  }
  if (filter === 'nonBreaking') {
    return changes.filter((change) => !change.breaking);
  }
  if (filter === 'all') {
    return changes;
  }
  return changes.filter((change) => change.severity === filter);
}

function filterLabel(filter: Filter) {
  if (filter === 'nonBreaking') {
    return 'Non-Breaking';
  }
  return filter === 'all' ? 'All' : filter.charAt(0) + filter.slice(1).toLowerCase();
}

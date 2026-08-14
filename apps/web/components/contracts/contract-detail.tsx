'use client';

import Link from 'next/link';
import { GitCompareArrows, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useContract, useCreateContractVersion } from '@/hooks/use-contracts';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { ContractChange } from '@/types';
import { BreakingBadge, ChangeIcon, SeverityBadge } from './change-badges';
import { SpecificationEditor } from './specification-editor';
import { ValuePreview } from './value-preview';

export function ContractDetail({ projectId, contractId }: { projectId: string; contractId: string }) {
  const { data: contract, isLoading, isError } = useContract(contractId);
  const createVersion = useCreateContractVersion(projectId, contractId);
  const [uploading, setUploading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  if (isLoading) {
    return <LoadingPanel label="Loading contract..." />;
  }

  if (isError || !contract) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Contract could not be loaded.
      </div>
    );
  }

  const latestChanges = contract.changes ?? [];
  const breakingChanges = latestChanges.filter((change) => change.breaking);
  const nextLabel = `v${contract.versionCount + 1}`;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-ink">{contract.name}</h1>
            {contract.currentVersion ? (
              <StatusBadge tone="green">Current {contract.currentVersion.versionLabel}</StatusBadge>
            ) : (
              <StatusBadge>No versions</StatusBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-zinc-600">{contract.description || 'No description provided.'}</p>
          <p className="mt-1 text-xs text-zinc-500">
            Provider: {contract.provider.name} · Last updated {formatDate(contract.updatedAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" aria-hidden />}
            onClick={() => {
              setApiError(null);
              setUploading(true);
            }}
          >
            Upload New Version
          </Button>
          <Link href={`/projects/${projectId}/contracts/${contract.id}/compare`}>
            <Button icon={<GitCompareArrows className="h-4 w-4" aria-hidden />}>Compare Versions</Button>
          </Link>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Versions" value={contract.versionCount} />
        <Metric label="Total Changes" value={contract._count?.changes ?? latestChanges.length} />
        <Metric label="Breaking Changes" value={contract.breakingChangeCount} tone={contract.breakingChangeCount > 0 ? 'red' : 'green'} />
        <Metric label="OpenAPI" value={contract.currentVersion?.openapiVersion ?? 'None'} />
      </section>

      {uploading ? (
        <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Upload New Version</h2>
              <p className="mt-1 text-sm text-zinc-600">
                Current version: {contract.currentVersion?.versionLabel ?? 'none'}
              </p>
            </div>
            <Button onClick={() => setUploading(false)}>Cancel</Button>
          </div>
          <SpecificationEditor
            defaultLabel={nextLabel}
            submitLabel="Save Contract Version"
            isPending={createVersion.isPending}
            apiError={apiError}
            onSubmit={async (input) => {
              setApiError(null);
              try {
                await createVersion.mutateAsync(input);
                setUploading(false);
              } catch (error) {
                setApiError(getErrorMessage(error, 'Contract version could not be saved.'));
              }
            }}
          />
        </section>
      ) : null}

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Version History</h2>
        </div>
        {contract.versions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Version</th>
                  <th className="px-4 py-3 font-semibold">OpenAPI</th>
                  <th className="px-4 py-3 font-semibold">Format</th>
                  <th className="px-4 py-3 font-semibold">Hash</th>
                  <th className="px-4 py-3 font-semibold">Source</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {contract.versions.map((version) => (
                  <tr key={version.id}>
                    <td className="px-4 py-3 font-medium text-ink">{version.versionLabel}</td>
                    <td className="px-4 py-3">{version.openapiVersion}</td>
                    <td className="px-4 py-3">{version.specificationFormat}</td>
                    <td className="px-4 py-3 font-mono text-xs">{version.contentHash.slice(0, 12)}</td>
                    <td className="px-4 py-3">{version.source}</td>
                    <td className="px-4 py-3 text-zinc-600">{formatDate(version.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-4 py-6 text-sm text-zinc-600">
            Upload an OpenAPI specification to create the first version.
          </div>
        )}
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <ChangeList title="Latest Changes" changes={latestChanges} />
        <ChangeList title="Breaking Changes" changes={breakingChanges} />
      </section>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: number | string; tone?: 'red' | 'green' }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-sm font-medium text-zinc-600">{label}</p>
      <p className={`mt-3 text-3xl font-semibold ${tone === 'red' ? 'text-danger' : 'text-ink'}`}>{value}</p>
    </div>
  );
}

function ChangeList({ title, changes }: { title: string; changes?: ContractChange[] }) {
  return (
    <section className="rounded-lg border border-line bg-white shadow-panel">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
      </div>
      {changes && changes.length > 0 ? (
        <div className="divide-y divide-line">
          {changes.slice(0, 8).map((change) => (
            <details key={change.id} className="group px-4 py-3">
              <summary className="flex cursor-pointer list-none items-start gap-3">
                <ChangeIcon severity={change.severity} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{change.summary}</span>
                  <span className="mt-1 flex flex-wrap gap-2">
                    <BreakingBadge breaking={change.breaking} />
                    <SeverityBadge severity={change.severity} />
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
                {change.breaking ? (
                  <Link href={`/contract-changes/${change.id}/impacts`} className="text-sm font-medium text-accent hover:underline">
                    View Impact{change._count?.impacts ? ` (${change._count.impacts})` : ''}
                  </Link>
                ) : null}
              </div>
            </details>
          ))}
        </div>
      ) : (
        <div className="px-4 py-6 text-sm text-zinc-600">No changes recorded yet.</div>
      )}
    </section>
  );
}

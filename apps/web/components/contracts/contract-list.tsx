'use client';

import Link from 'next/link';
import { Braces, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useCreateContract, useContracts, useDeleteContract } from '@/hooks/use-contracts';
import { useProviders } from '@/hooks/use-projects';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { ContractSummary } from '@/types';
import { SpecificationEditor } from './specification-editor';

export function ContractList({ projectId }: { projectId: string }) {
  const { data: contracts, isLoading, isError } = useContracts(projectId);
  const { data: providers } = useProviders(projectId);
  const createContract = useCreateContract(projectId);
  const deleteContract = useDeleteContract(projectId);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ContractSummary | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  if (isLoading) {
    return <LoadingPanel label="Loading API contracts..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        API contracts could not be loaded.
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">OpenAPI Contracts</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Upload OpenAPI specifications, store versions, and compare deterministic compatibility changes.
          </p>
        </div>
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" aria-hidden />}
          onClick={() => {
            setApiError(null);
            setCreating(true);
          }}
        >
          Add Contract
        </Button>
      </div>

      {creating ? (
        <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
          <CreateContractForm
            providers={providers ?? []}
            isPending={createContract.isPending}
            apiError={apiError}
            onCancel={() => setCreating(false)}
            onSubmit={async (input) => {
              setApiError(null);
              try {
                await createContract.mutateAsync(input);
                setCreating(false);
              } catch (error) {
                setApiError(getErrorMessage(error, 'Contract could not be created.'));
              }
            }}
          />
        </section>
      ) : null}

      {contracts && contracts.length > 0 ? (
        <section className="overflow-hidden rounded-lg border border-line bg-white shadow-panel">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Contract</th>
                <th className="px-4 py-3 font-semibold">Provider</th>
                <th className="px-4 py-3 font-semibold">Current Version</th>
                <th className="px-4 py-3 font-semibold">Versions</th>
                <th className="px-4 py-3 font-semibold">Breaking Changes</th>
                <th className="px-4 py-3 font-semibold">Last Updated</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {contracts.map((contract) => (
                <tr key={contract.id} className="align-top">
                  <td className="px-4 py-3">
                    <Link
                      href={`/projects/${projectId}/contracts/${contract.id}`}
                      className="font-medium text-ink hover:text-accent"
                    >
                      {contract.name}
                    </Link>
                    <p className="mt-1 max-w-md text-zinc-600">
                      {contract.description || 'No description provided.'}
                    </p>
                  </td>
                  <td className="px-4 py-3">{contract.provider.name}</td>
                  <td className="px-4 py-3">
                    {contract.currentVersion ? (
                      <StatusBadge tone="green">{contract.currentVersion.versionLabel}</StatusBadge>
                    ) : (
                      <StatusBadge>No versions</StatusBadge>
                    )}
                  </td>
                  <td className="px-4 py-3">{contract.versionCount}</td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={contract.breakingChangeCount > 0 ? 'red' : 'green'}>
                      {contract.breakingChangeCount}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{formatDate(contract.updatedAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Link href={`/projects/${projectId}/contracts/${contract.id}`}>
                        <Button icon={<ExternalLink className="h-4 w-4" aria-hidden />}>Open</Button>
                      </Link>
                      <Button
                        variant="ghost"
                        icon={<Trash2 className="h-4 w-4" aria-hidden />}
                        onClick={() => setDeleteTarget(contract)}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <section className="rounded-lg border border-line bg-white p-8 text-center shadow-panel">
          <Braces className="mx-auto h-9 w-9 text-zinc-400" aria-hidden />
          <h2 className="mt-3 text-lg font-semibold text-ink">No API contracts yet.</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-600">
            Upload your first OpenAPI specification to start monitoring API compatibility.
          </p>
          <Button
            className="mt-5"
            variant="primary"
            icon={<Plus className="h-4 w-4" aria-hidden />}
            onClick={() => setCreating(true)}
          >
            Add Contract
          </Button>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name ?? 'contract'}"?`}
        description="This deletes stored versions, comparisons, and findings for this contract."
        isLoading={deleteContract.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) {
            return;
          }
          await deleteContract.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

function CreateContractForm({
  providers,
  isPending,
  apiError,
  onCancel,
  onSubmit
}: {
  providers: Array<{ id: string; name: string }>;
  isPending: boolean;
  apiError: string | null;
  onCancel: () => void;
  onSubmit: (input: {
    name: string;
    description?: string;
    providerId: string;
    specification: string;
    versionLabel: string;
    fileName?: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [providerId, setProviderId] = useState(providers[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);

  function validateMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Contract name is required.');
      return;
    }
    if (!providerId) {
      setError('Select an API provider before saving a contract.');
      return;
    }
    setError(null);
  }

  return (
    <form className="grid gap-4" onSubmit={validateMetadata}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Add Contract</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Create the contract and its first OpenAPI version in one step.
          </p>
        </div>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <TextField label="Contract Name" value={name} onChange={(event) => setName(event.target.value)} />
        <SelectField label="API Provider" value={providerId} onChange={(event) => setProviderId(event.target.value)}>
          {providers.length === 0 ? <option value="">No providers available</option> : null}
          {providers.map((provider) => (
            <option key={provider.id} value={provider.id}>
              {provider.name}
            </option>
          ))}
        </SelectField>
      </div>
      <TextAreaField label="Description" value={description} onChange={(event) => setDescription(event.target.value)} />
      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-danger">
          {error}
        </div>
      ) : null}
      <SpecificationEditor
        defaultLabel="v1"
        submitLabel="Create Contract"
        isPending={isPending}
        apiError={apiError}
        onSubmit={async (spec) => {
          if (!name.trim() || !providerId) {
            setError(!name.trim() ? 'Contract name is required.' : 'Select an API provider first.');
            return;
          }
          await onSubmit({
            name: name.trim(),
            description: description.trim() || undefined,
            providerId,
            ...spec
          });
        }}
      />
    </form>
  );
}

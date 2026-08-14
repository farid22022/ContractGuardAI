'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { Braces, ExternalLink, Pencil, Plus, Server, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextAreaField, TextField } from '@/components/ui/field';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  useCreateProvider,
  useDeleteProvider,
  useProviders,
  useUpdateProvider
} from '@/hooks/use-projects';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { ApiProvider, ProviderInput } from '@/types';

type Mode = { type: 'closed' } | { type: 'create' } | { type: 'edit'; provider: ApiProvider };

export function ProviderManager({ projectId, compact = false }: { projectId: string; compact?: boolean }) {
  const { data: providers, isLoading, isError } = useProviders(projectId);
  const createProvider = useCreateProvider(projectId);
  const updateProvider = useUpdateProvider(projectId);
  const deleteProvider = useDeleteProvider(projectId);
  const [mode, setMode] = useState<Mode>({ type: 'closed' });
  const [apiError, setApiError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApiProvider | null>(null);

  async function submitProvider(input: ProviderInput) {
    setApiError(null);
    try {
      if (mode.type === 'edit') {
        await updateProvider.mutateAsync({ id: mode.provider.id, input });
      } else {
        await createProvider.mutateAsync(input);
      }
      setMode({ type: 'closed' });
    } catch (error) {
      setApiError(getErrorMessage(error, 'API provider could not be saved.'));
    }
  }

  if (isLoading) {
    return <LoadingPanel label="Loading API providers..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        API providers could not be loaded.
      </div>
    );
  }

  return (
    <section className="rounded-lg border border-line bg-white shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-ink">API Providers</h2>
          </div>
          {!compact ? (
            <p className="mt-1 text-sm text-zinc-600">
              Register provider metadata and attach OpenAPI contracts.
            </p>
          ) : null}
        </div>
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" aria-hidden />}
          onClick={() => {
            setApiError(null);
            setMode({ type: 'create' });
          }}
        >
          Add API Provider
        </Button>
      </div>

      {mode.type !== 'closed' ? (
        <div className="border-b border-line bg-zinc-50 p-4">
          <ProviderForm
            initialValue={mode.type === 'edit' ? mode.provider : undefined}
            apiError={apiError}
            isPending={createProvider.isPending || updateProvider.isPending}
            submitLabel={mode.type === 'edit' ? 'Save Provider' : 'Create Provider'}
            onCancel={() => setMode({ type: 'closed' })}
            onSubmit={submitProvider}
          />
        </div>
      ) : null}

      {providers && providers.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Base URL</th>
                <th className="px-4 py-3 font-semibold">Created</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {providers.map((provider) => (
                <tr key={provider.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{provider.name}</p>
                    <p className="mt-1 text-zinc-600">
                      {provider.description || 'No description provided.'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {provider.baseUrl ? (
                      <a
                        className="inline-flex items-center gap-1 text-accent hover:underline"
                        href={provider.baseUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {provider.baseUrl}
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      </a>
                    ) : (
                      <StatusBadge>Not set</StatusBadge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{formatDate(provider.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button
                        icon={<Pencil className="h-4 w-4" aria-hidden />}
                        onClick={() => {
                          setApiError(null);
                          setMode({ type: 'edit', provider });
                        }}
                      >
                        Edit
                      </Button>
                      <Link href={`/projects/${projectId}/contracts`}>
                        <Button icon={<Braces className="h-4 w-4" aria-hidden />}>Contracts</Button>
                      </Link>
                      <Button
                        variant="ghost"
                        icon={<Trash2 className="h-4 w-4" aria-hidden />}
                        onClick={() => setDeleteTarget(provider)}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="px-4 py-8 text-center">
          <h3 className="font-semibold text-ink">No API providers configured.</h3>
          <p className="mt-1 text-sm text-zinc-600">
            Add the provider API that consumers depend on.
          </p>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name ?? 'provider'}"?`}
        description="This action cannot be undone."
        isLoading={deleteProvider.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) {
            return;
          }
          await deleteProvider.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}

function ProviderForm({
  initialValue,
  submitLabel,
  isPending,
  apiError,
  onSubmit,
  onCancel
}: {
  initialValue?: ApiProvider;
  submitLabel: string;
  isPending: boolean;
  apiError: string | null;
  onSubmit: (input: ProviderInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<ProviderInput>({
    name: initialValue?.name ?? '',
    description: initialValue?.description ?? '',
    baseUrl: initialValue?.baseUrl ?? ''
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ProviderInput, string>>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Partial<Record<keyof ProviderInput, string>> = {};
    if (!values.name.trim()) {
      nextErrors.name = 'Provider name is required.';
    }
    if (values.baseUrl) {
      try {
        new URL(values.baseUrl);
      } catch {
        nextErrors.baseUrl = 'Enter a valid URL, including http:// or https://.';
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    await onSubmit({
      name: values.name.trim(),
      description: values.description?.trim(),
      baseUrl: values.baseUrl?.trim() || undefined
    });
  }

  return (
    <form className="grid gap-4" onSubmit={handleSubmit}>
      {apiError ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-danger">
          {apiError}
        </div>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <TextField
          label="Name"
          value={values.name}
          error={errors.name}
          onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
        />
        <TextField
          label="Base URL"
          placeholder="https://api.example.com"
          value={values.baseUrl}
          error={errors.baseUrl}
          onChange={(event) =>
            setValues((current) => ({ ...current, baseUrl: event.target.value }))
          }
        />
      </div>
      <TextAreaField
        label="Description"
        value={values.description}
        onChange={(event) =>
          setValues((current) => ({ ...current, description: event.target.value }))
        }
      />
      <div className="flex justify-end gap-2">
        <Button icon={<X className="h-4 w-4" aria-hidden />} disabled={isPending} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={isPending}>
          {isPending ? 'Saving...' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

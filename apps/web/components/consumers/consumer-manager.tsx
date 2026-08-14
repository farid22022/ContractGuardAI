'use client';

import { consumerLanguages, consumerTypes, packageManagers } from '@contractguard/shared';
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { ExternalLink, FileScan, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  useConsumers,
  useCreateConsumer,
  useDeleteConsumer,
  useUpdateConsumer
} from '@/hooks/use-projects';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { Consumer, ConsumerInput } from '@/types';

type Mode = { type: 'closed' } | { type: 'create' } | { type: 'edit'; consumer: Consumer };

export function ConsumerManager({ projectId, compact = false }: { projectId: string; compact?: boolean }) {
  const { data: consumers, isLoading, isError } = useConsumers(projectId);
  const createConsumer = useCreateConsumer(projectId);
  const updateConsumer = useUpdateConsumer(projectId);
  const deleteConsumer = useDeleteConsumer(projectId);
  const [mode, setMode] = useState<Mode>({ type: 'closed' });
  const [apiError, setApiError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Consumer | null>(null);

  async function submitConsumer(input: ConsumerInput) {
    setApiError(null);
    try {
      if (mode.type === 'edit') {
        await updateConsumer.mutateAsync({ id: mode.consumer.id, input });
      } else {
        await createConsumer.mutateAsync(input);
      }
      setMode({ type: 'closed' });
    } catch (error) {
      setApiError(getErrorMessage(error, 'Consumer application could not be saved.'));
    }
  }

  if (isLoading) {
    return <LoadingPanel label="Loading consumers..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Consumer applications could not be loaded.
      </div>
    );
  }

  return (
    <section className="rounded-lg border border-line bg-white shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-ink">Consumer Applications</h2>
          </div>
          {!compact ? (
            <p className="mt-1 text-sm text-zinc-600">
              Register applications that depend on project APIs.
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
          Add Consumer
        </Button>
      </div>

      {mode.type !== 'closed' ? (
        <div className="border-b border-line bg-zinc-50 p-4">
          <ConsumerForm
            initialValue={mode.type === 'edit' ? mode.consumer : undefined}
            apiError={apiError}
            isPending={createConsumer.isPending || updateConsumer.isPending}
            submitLabel={mode.type === 'edit' ? 'Save Consumer' : 'Create Consumer'}
            onCancel={() => setMode({ type: 'closed' })}
            onSubmit={submitConsumer}
          />
        </div>
      ) : null}

      {consumers && consumers.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Stack</th>
                <th className="px-4 py-3 font-semibold">Repository</th>
                <th className="px-4 py-3 font-semibold">Local Path</th>
                <th className="px-4 py-3 font-semibold">Scan</th>
                <th className="px-4 py-3 font-semibold">Created</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {consumers.map((consumer) => (
                <tr key={consumer.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{consumer.name}</p>
                    <p className="mt-1 text-zinc-600">
                      {consumer.description || 'No description provided.'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone="blue">{consumer.type}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">
                    <p>{consumer.language}</p>
                    <p className="text-zinc-500">
                      {consumer.framework || 'Framework not set'} / {consumer.packageManager}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {consumer.repositoryUrl ? (
                      <a
                        className="inline-flex max-w-[220px] items-center gap-1 truncate text-accent hover:underline"
                        href={consumer.repositoryUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {consumer.repositoryUrl}
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      </a>
                    ) : (
                      <StatusBadge>Not set</StatusBadge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <code className="break-all rounded bg-zinc-100 px-1.5 py-1 text-xs text-zinc-700">
                      {consumer.localPath || 'Not set'}
                    </code>
                  </td>
                  <td className="px-4 py-3">
                    <div className="grid gap-1">
                      <StatusBadge tone={consumer.lastScan?.status === 'COMPLETED' ? 'green' : consumer.lastScan?.status === 'FAILED' ? 'red' : 'neutral'}>
                        {consumer.lastScan?.status ?? 'Not scanned'}
                      </StatusBadge>
                      <span className="text-xs text-zinc-500">
                        {consumer.apiUsageCount ?? 0} usages / {consumer.impactCount ?? 0} impacts
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{formatDate(consumer.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Link href={`/projects/${projectId}/consumers/${consumer.id}`}>
                        <Button icon={<FileScan className="h-4 w-4" aria-hidden />}>
                          Scan
                        </Button>
                      </Link>
                      <Button
                        icon={<Pencil className="h-4 w-4" aria-hidden />}
                        onClick={() => {
                          setApiError(null);
                          setMode({ type: 'edit', consumer });
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        icon={<Trash2 className="h-4 w-4" aria-hidden />}
                        onClick={() => setDeleteTarget(consumer)}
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
          <h3 className="font-semibold text-ink">No consumer applications registered.</h3>
          <p className="mt-1 text-sm text-zinc-600">
            Add the frontend, backend, or service that depends on this project API.
          </p>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name ?? 'consumer'}"?`}
        description="This action cannot be undone."
        isLoading={deleteConsumer.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) {
            return;
          }
          await deleteConsumer.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}

function ConsumerForm({
  initialValue,
  submitLabel,
  isPending,
  apiError,
  onSubmit,
  onCancel
}: {
  initialValue?: Consumer;
  submitLabel: string;
  isPending: boolean;
  apiError: string | null;
  onSubmit: (input: ConsumerInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<ConsumerInput>({
    name: initialValue?.name ?? '',
    description: initialValue?.description ?? '',
    type: initialValue?.type ?? 'FRONTEND',
    repositoryUrl: initialValue?.repositoryUrl ?? '',
    localPath: initialValue?.localPath ?? '',
    language: initialValue?.language ?? 'TYPESCRIPT',
    framework: initialValue?.framework ?? '',
    packageManager: initialValue?.packageManager ?? 'PNPM'
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ConsumerInput, string>>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Partial<Record<keyof ConsumerInput, string>> = {};
    if (!values.name.trim()) {
      nextErrors.name = 'Consumer name is required.';
    }
    if (values.repositoryUrl) {
      try {
        new URL(values.repositoryUrl);
      } catch {
        nextErrors.repositoryUrl = 'Enter a valid URL, including http:// or https://.';
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    await onSubmit({
      ...values,
      name: values.name.trim(),
      description: values.description?.trim(),
      repositoryUrl: values.repositoryUrl?.trim() || undefined,
      localPath: values.localPath?.trim() || undefined,
      framework: values.framework?.trim() || undefined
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
        <SelectField
          label="Type"
          value={values.type}
          onChange={(event) =>
            setValues((current) => ({ ...current, type: event.target.value as ConsumerInput['type'] }))
          }
        >
          {consumerTypes.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </SelectField>
      </div>
      <TextAreaField
        label="Description"
        value={values.description}
        onChange={(event) =>
          setValues((current) => ({ ...current, description: event.target.value }))
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <SelectField
          label="Language"
          value={values.language}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              language: event.target.value as ConsumerInput['language']
            }))
          }
        >
          {consumerLanguages.map((language) => (
            <option key={language} value={language}>
              {language}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Framework"
          placeholder="Next.js"
          value={values.framework}
          onChange={(event) =>
            setValues((current) => ({ ...current, framework: event.target.value }))
          }
        />
        <SelectField
          label="Package Manager"
          value={values.packageManager}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              packageManager: event.target.value as ConsumerInput['packageManager']
            }))
          }
        >
          {packageManagers.map((manager) => (
            <option key={manager} value={manager}>
              {manager}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <TextField
          label="Repository URL"
          placeholder="https://github.com/example/customer-frontend"
          value={values.repositoryUrl}
          error={errors.repositoryUrl}
          onChange={(event) =>
            setValues((current) => ({ ...current, repositoryUrl: event.target.value }))
          }
        />
        <TextField
          label="Local Path"
          placeholder="C:\\Projects\\customer-frontend"
          value={values.localPath}
          onChange={(event) =>
            setValues((current) => ({ ...current, localPath: event.target.value }))
          }
        />
      </div>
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

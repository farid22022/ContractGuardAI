'use client';

import { ChangeEvent, useState } from 'react';
import { CheckCircle2, FileUp, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TextAreaField, TextField } from '@/components/ui/field';
import { StatusBadge } from '@/components/ui/status-badge';
import { useValidateSpecification } from '@/hooks/use-contracts';
import { getErrorMessage } from '@/lib/api';
import { ValidationResult } from '@/types';

type SpecificationDraft = {
  specification: string;
  fileName?: string;
  validation?: ValidationResult;
};

export function SpecificationEditor({
  defaultLabel,
  submitLabel,
  isPending,
  apiError,
  onSubmit
}: {
  defaultLabel: string;
  submitLabel: string;
  isPending: boolean;
  apiError?: string | null;
  onSubmit: (input: { specification: string; versionLabel: string; fileName?: string }) => Promise<void>;
}) {
  const validateSpecification = useValidateSpecification();
  const [mode, setMode] = useState<'upload' | 'paste'>('paste');
  const [versionLabel, setVersionLabel] = useState(defaultLabel);
  const [draft, setDraft] = useState<SpecificationDraft>({ specification: '' });
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setLocalError('Specification files must be 10 MB or smaller.');
      return;
    }

    const text = await file.text();
    setDraft({ specification: text, fileName: file.name });
    setLocalError(null);
  }

  async function validate() {
    setLocalError(null);
    try {
      const result = await validateSpecification.mutateAsync({
        specification: draft.specification,
        fileName: draft.fileName
      });
      setDraft((current) => ({ ...current, validation: result }));
      if (!result.valid) {
        setLocalError(result.errors[0]?.message ?? 'The OpenAPI specification is invalid.');
      }
    } catch (error) {
      setLocalError(getErrorMessage(error, 'The OpenAPI specification could not be validated.'));
    }
  }

  async function save() {
    if (!versionLabel.trim()) {
      setLocalError('Version label is required.');
      return;
    }
    if (!draft.specification.trim()) {
      setLocalError('Specification content is required.');
      return;
    }
    const validation = draft.validation?.valid
      ? draft.validation
      : await validateSpecification.mutateAsync({
          specification: draft.specification,
          fileName: draft.fileName
        });

    if (!validation.valid) {
      setDraft((current) => ({ ...current, validation }));
      setLocalError(validation.errors[0]?.message ?? 'The OpenAPI specification is invalid.');
      return;
    }

    await onSubmit({
      specification: draft.specification,
      versionLabel: versionLabel.trim(),
      fileName: draft.fileName
    });
  }

  const canSave = Boolean(draft.specification.trim()) && Boolean(versionLabel.trim()) && !isPending;

  return (
    <div className="grid gap-4">
      <div className="inline-flex w-fit rounded-md border border-line bg-zinc-50 p-1">
        <button
          type="button"
          className={`rounded px-3 py-1.5 text-sm font-medium ${mode === 'paste' ? 'bg-white text-ink shadow-sm' : 'text-zinc-600'}`}
          onClick={() => setMode('paste')}
        >
          Paste Specification
        </button>
        <button
          type="button"
          className={`rounded px-3 py-1.5 text-sm font-medium ${mode === 'upload' ? 'bg-white text-ink shadow-sm' : 'text-zinc-600'}`}
          onClick={() => setMode('upload')}
        >
          Upload File
        </button>
      </div>

      <TextField
        label="Version Label"
        value={versionLabel}
        onChange={(event) => setVersionLabel(event.target.value)}
      />

      {mode === 'upload' ? (
        <label className="grid min-h-40 cursor-pointer place-items-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center transition hover:border-accent hover:bg-blue-50">
          <input
            className="sr-only"
            type="file"
            accept=".json,.yaml,.yml,.openapi.json,application/json,application/yaml,text/yaml"
            onChange={handleFile}
          />
          <span className="grid gap-2 text-sm text-zinc-600">
            <FileUp className="mx-auto h-7 w-7 text-zinc-500" aria-hidden />
            <span className="font-medium text-ink">Choose an OpenAPI JSON or YAML file</span>
            <span>{draft.fileName ? draft.fileName : 'Maximum size 10 MB'}</span>
          </span>
        </label>
      ) : (
        <TextAreaField
          label="Specification"
          className="min-h-[320px] font-mono text-xs leading-5"
          value={draft.specification}
          onChange={(event) =>
            setDraft({ specification: event.target.value, fileName: undefined, validation: undefined })
          }
        />
      )}

      {draft.validation?.valid ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" aria-hidden />
          OpenAPI specification is valid.
          <StatusBadge tone="green">OpenAPI {draft.validation.openapiVersion}</StatusBadge>
          <StatusBadge>{draft.validation.format?.toUpperCase()}</StatusBadge>
          <StatusBadge>{draft.validation.endpointCount ?? 0} endpoints</StatusBadge>
          <StatusBadge>{draft.validation.schemaCount ?? 0} schemas</StatusBadge>
        </div>
      ) : null}

      {localError || apiError ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-danger">
          {localError || apiError}
        </div>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          icon={validateSpecification.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CheckCircle2 className="h-4 w-4" aria-hidden />}
          disabled={!draft.specification.trim() || validateSpecification.isPending}
          onClick={validate}
        >
          {validateSpecification.isPending ? 'Validating...' : 'Validate Specification'}
        </Button>
        <Button
          variant="primary"
          icon={isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
          disabled={!canSave}
          onClick={save}
        >
          {isPending ? 'Saving...' : submitLabel}
        </Button>
      </div>
    </div>
  );
}

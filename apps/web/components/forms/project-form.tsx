'use client';

import { FormEvent, useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TextAreaField, TextField } from '@/components/ui/field';
import { ProjectInput } from '@/types';

type ProjectFormProps = {
  initialValue?: ProjectInput;
  submitLabel: string;
  isPending?: boolean;
  onSubmit: (input: ProjectInput) => Promise<void> | void;
  onCancel?: () => void;
  apiError?: string | null;
};

export function ProjectForm({
  initialValue,
  submitLabel,
  isPending,
  onSubmit,
  onCancel,
  apiError
}: ProjectFormProps) {
  const [values, setValues] = useState<ProjectInput>({
    name: initialValue?.name ?? '',
    description: initialValue?.description ?? ''
  });
  const [nameError, setNameError] = useState<string | undefined>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values.name.trim()) {
      setNameError('Project name is required.');
      return;
    }
    setNameError(undefined);
    await onSubmit({
      name: values.name.trim(),
      description: values.description?.trim()
    });
  }

  return (
    <form className="grid gap-4" onSubmit={handleSubmit}>
      {apiError ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-danger">
          {apiError}
        </div>
      ) : null}
      <TextField
        label="Project Name"
        value={values.name}
        error={nameError}
        onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
      />
      <TextAreaField
        label="Description"
        value={values.description}
        onChange={(event) =>
          setValues((current) => ({ ...current, description: event.target.value }))
        }
      />
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel ? (
          <Button onClick={onCancel} disabled={isPending}>
            Cancel
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          disabled={isPending}
          icon={<Save className="h-4 w-4" aria-hidden />}
        >
          {isPending ? 'Saving...' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

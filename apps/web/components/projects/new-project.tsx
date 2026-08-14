'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ProjectForm } from '@/components/forms/project-form';
import { getErrorMessage } from '@/lib/api';
import { useCreateProject } from '@/hooks/use-projects';
import { ProjectInput } from '@/types';

export function NewProject() {
  const router = useRouter();
  const createProject = useCreateProject();
  const [apiError, setApiError] = useState<string | null>(null);

  async function handleSubmit(input: ProjectInput) {
    setApiError(null);
    try {
      const project = await createProject.mutateAsync(input);
      router.replace(`/projects/${project.id}`);
    } catch (error) {
      setApiError(getErrorMessage(error, 'Project could not be created.'));
    }
  }

  return (
    <section className="max-w-2xl rounded-lg border border-line bg-white p-5 shadow-panel">
      <div className="mb-5">
        <h1 className="text-2xl font-semibold text-ink">Create Project</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Projects group one API provider surface with the consumers that depend on it.
        </p>
      </div>
      <ProjectForm
        submitLabel="Create Project"
        isPending={createProject.isPending}
        apiError={apiError}
        onCancel={() => router.push('/projects')}
        onSubmit={handleSubmit}
      />
    </section>
  );
}

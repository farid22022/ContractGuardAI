'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ProjectForm } from '@/components/forms/project-form';
import { LoadingPanel } from '@/components/ui/loading';
import { getErrorMessage } from '@/lib/api';
import { useProject, useUpdateProject } from '@/hooks/use-projects';
import { ProjectInput } from '@/types';

export function ProjectSettings({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { data: project, isLoading, isError } = useProject(projectId);
  const updateProject = useUpdateProject(projectId);
  const [apiError, setApiError] = useState<string | null>(null);

  if (isLoading) {
    return <LoadingPanel label="Loading project settings..." />;
  }

  if (isError || !project) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Project settings could not be loaded.
      </div>
    );
  }

  async function handleSubmit(input: ProjectInput) {
    setApiError(null);
    try {
      await updateProject.mutateAsync(input);
      router.push(`/projects/${projectId}`);
    } catch (error) {
      setApiError(getErrorMessage(error, 'Project could not be updated.'));
    }
  }

  return (
    <section className="max-w-2xl rounded-lg border border-line bg-white p-5 shadow-panel">
      <div className="mb-5">
        <h1 className="text-2xl font-semibold text-ink">Project Settings</h1>
        <p className="mt-1 text-sm text-zinc-600">Edit project identity and description.</p>
      </div>
      <ProjectForm
        initialValue={{
          name: project.name,
          description: project.description ?? ''
        }}
        submitLabel="Save Project"
        isPending={updateProject.isPending}
        apiError={apiError}
        onCancel={() => router.push(`/projects/${projectId}`)}
        onSubmit={handleSubmit}
      />
    </section>
  );
}

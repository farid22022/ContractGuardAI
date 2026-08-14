'use client';

import Link from 'next/link';
import { ExternalLink, Plus, Settings, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useDeleteProject, useProjects } from '@/hooks/use-projects';
import { formatDate } from '@/lib/utils';
import { ProjectSummary } from '@/types';

export function ProjectList() {
  const { data: projects, isLoading, isError } = useProjects();
  const deleteProject = useDeleteProject();
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);

  if (isLoading) {
    return <LoadingPanel label="Loading projects..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Projects could not be loaded.
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Projects</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Project ownership is enforced on the server for every provider and consumer.
          </p>
        </div>
        <Link href="/projects/new">
          <Button variant="primary" icon={<Plus className="h-4 w-4" aria-hidden />}>
            New Project
          </Button>
        </Link>
      </div>

      {projects && projects.length > 0 ? (
        <section className="overflow-hidden rounded-lg border border-line bg-white shadow-panel">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-zinc-50 text-xs uppercase tracking-normal text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Project</th>
                <th className="px-4 py-3 font-semibold">Providers</th>
                <th className="px-4 py-3 font-semibold">Consumers</th>
                <th className="px-4 py-3 font-semibold">Contracts</th>
                <th className="px-4 py-3 font-semibold">Open Findings</th>
                <th className="px-4 py-3 font-semibold">Health</th>
                <th className="px-4 py-3 font-semibold">Created</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {projects.map((project) => (
                <tr key={project.id} className="align-top">
                  <td className="px-4 py-3">
                    <Link
                      href={`/projects/${project.id}`}
                      className="font-medium text-ink hover:text-accent"
                    >
                      {project.name}
                    </Link>
                    <p className="mt-1 max-w-xl text-zinc-600">
                      {project.description || 'No description provided.'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={project.providerCount > 0 ? 'green' : 'neutral'}>
                      {project.providerCount}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={project.consumerCount > 0 ? 'green' : 'neutral'}>
                      {project.consumerCount}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={project.contractCount > 0 ? 'green' : 'neutral'}>
                      {project.contractCount}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={project.openFindingCount > 0 ? 'red' : 'green'}>
                      {project.openFindingCount}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={healthTone(project.health?.status)}>
                      {project.health?.status ?? 'UNKNOWN'}
                    </StatusBadge>
                    {project.health?.message && (
                      <p className="mt-1 max-w-40 text-xs text-zinc-500">{project.health.message}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{formatDate(project.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Link href={`/projects/${project.id}`}>
                        <Button icon={<ExternalLink className="h-4 w-4" aria-hidden />}>Open</Button>
                      </Link>
                      <Link href={`/projects/${project.id}/settings`}>
                        <Button icon={<Settings className="h-4 w-4" aria-hidden />}>
                          Settings
                        </Button>
                      </Link>
                      <Button
                        variant="ghost"
                        title={`Delete ${project.name}`}
                        icon={<Trash2 className="h-4 w-4" aria-hidden />}
                        onClick={() => setDeleteTarget(project)}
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
          <h2 className="text-lg font-semibold text-ink">No projects yet.</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-600">
            Create your first ContractGuard project to start monitoring API contracts.
          </p>
          <Link href="/projects/new" className="mt-5 inline-flex">
            <Button variant="primary" icon={<Plus className="h-4 w-4" aria-hidden />}>
              Create Project
            </Button>
          </Link>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name ?? 'project'}"?`}
        description="This action cannot be undone. Providers and consumers in this project will also be deleted."
        isLoading={deleteProject.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) {
            return;
          }
          await deleteProject.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

function healthTone(status?: string) {
  if (status === 'HEALTHY') {
    return 'green' as const;
  }
  if (status === 'WARNING') {
    return 'amber' as const;
  }
  if (status === 'CRITICAL') {
    return 'red' as const;
  }
  return 'neutral' as const;
}

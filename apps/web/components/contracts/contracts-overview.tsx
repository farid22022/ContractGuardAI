'use client';

import Link from 'next/link';
import { useQueries } from '@tanstack/react-query';
import { ExternalLink, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useProjects } from '@/hooks/use-projects';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { ContractSummary } from '@/types';

export function ContractsOverview() {
  const { data: projects, isLoading, isError } = useProjects();
  const contractQueries = useQueries({
    queries: (projects ?? []).map((project) => ({
      queryKey: ['projects', project.id, 'contracts'],
      queryFn: async () => {
        const response = await api.get<ContractSummary[]>(`/projects/${project.id}/contracts`);
        return response.data.map((contract) => ({ ...contract, project }));
      },
      enabled: Boolean(projects)
    }))
  });

  if (isLoading) {
    return <LoadingPanel label="Loading contracts..." />;
  }

  if (isError || !projects) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Contracts could not be loaded.
      </div>
    );
  }

  const contracts = contractQueries.flatMap((query) => query.data ?? []);
  const loadingContracts = contractQueries.some((query) => query.isLoading);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">OpenAPI Contracts</h1>
          <p className="mt-1 text-sm text-zinc-600">
            All uploaded OpenAPI contracts across your projects.
          </p>
        </div>
        {projects[0] ? (
          <Link href={`/projects/${projects[0].id}/contracts`}>
            <Button variant="primary" icon={<Plus className="h-4 w-4" aria-hidden />}>
              Add Contract
            </Button>
          </Link>
        ) : null}
      </div>

      {loadingContracts ? <LoadingPanel label="Loading contract rows..." /> : null}

      {contracts.length > 0 ? (
        <section className="overflow-hidden rounded-lg border border-line bg-white shadow-panel">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Contract</th>
                <th className="px-4 py-3 font-semibold">Project</th>
                <th className="px-4 py-3 font-semibold">Provider</th>
                <th className="px-4 py-3 font-semibold">Current Version</th>
                <th className="px-4 py-3 font-semibold">Breaking</th>
                <th className="px-4 py-3 font-semibold">Updated</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {contracts.map((contract) => (
                <tr key={contract.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{contract.name}</p>
                    <p className="mt-1 text-zinc-600">{contract.description || 'No description provided.'}</p>
                  </td>
                  <td className="px-4 py-3">{contract.project.name}</td>
                  <td className="px-4 py-3">{contract.provider.name}</td>
                  <td className="px-4 py-3">
                    {contract.currentVersion ? (
                      <StatusBadge tone="green">{contract.currentVersion.versionLabel}</StatusBadge>
                    ) : (
                      <StatusBadge>No versions</StatusBadge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={contract.breakingChangeCount > 0 ? 'red' : 'green'}>
                      {contract.breakingChangeCount}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{formatDate(contract.updatedAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Link href={`/projects/${contract.project.id}/contracts/${contract.id}`}>
                        <Button icon={<ExternalLink className="h-4 w-4" aria-hidden />}>Open</Button>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <section className="rounded-lg border border-line bg-white p-8 text-center shadow-panel">
          <h2 className="text-lg font-semibold text-ink">No API contracts yet.</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-600">
            Upload your first OpenAPI specification to start monitoring API compatibility.
          </p>
          {projects[0] ? (
            <Link href={`/projects/${projects[0].id}/contracts`} className="mt-5 inline-flex">
              <Button variant="primary" icon={<Plus className="h-4 w-4" aria-hidden />}>
                Add Contract
              </Button>
            </Link>
          ) : null}
        </section>
      )}
    </div>
  );
}

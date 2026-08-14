'use client';

import Link from 'next/link';
import { ArrowLeft, ExternalLink, Play, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  useGitHubRepositories,
  useGitHubRepository,
  useGitHubRepositoryBranches,
  useGitHubRepositoryFiles,
  useStartGitHubAnalysis
} from '@/hooks/use-github';
import { useProjects } from '@/hooks/use-projects';
import { getErrorMessage } from '@/lib/api';

export function GitHubRepositoryDetail({ repositoryId }: { repositoryId: string }) {
  const { data: repository, isLoading } = useGitHubRepository(repositoryId);
  const { data: repositories = [] } = useGitHubRepositories();
  const { data: branches = [] } = useGitHubRepositoryBranches(repositoryId);
  const [selectedBranch, setSelectedBranch] = useState('');
  const branch = selectedBranch || repository?.defaultBranch;
  const { data: files = [] } = useGitHubRepositoryFiles(repositoryId, branch);
  const { data: projects = [] } = useProjects();
  const start = useStartGitHubAnalysis();
  const [projectId, setProjectId] = useState('');
  const [consumerIds, setConsumerIds] = useState<string[]>([]);

  const consumerRepositories = useMemo(
    () => repositories.filter((item) => item.id !== repositoryId),
    [repositories, repositoryId]
  );

  if (isLoading || !repository) {
    return <LoadingPanel label="Loading repository..." />;
  }

  const analysisBranch = branch ?? repository.defaultBranch;

  return (
    <div className="grid gap-5">
      <div>
        <Link href="/github/repositories" className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Repositories
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-ink">{repository.fullName}</h1>
            <p className="mt-1 text-sm text-zinc-600">{repository.description ?? 'Repository connected to GitHub.'}</p>
          </div>
          <a className="inline-flex items-center gap-1 text-sm font-medium text-accent" href={repository.htmlUrl} target="_blank" rel="noreferrer">
            GitHub
            <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        </div>
      </div>

      <section className="grid gap-3 md:grid-cols-4">
        <Metric label="Status" value={repository.status} tone={repository.status === 'SYNCED' ? 'green' : 'amber'} />
        <Metric label="Visibility" value={repository.visibility} tone={repository.private ? 'amber' : 'green'} />
        <Metric label="Branches" value={`${branches.length}`} tone="blue" />
        <Metric label="Analyses" value={`${repository._count?.providerAnalyses ?? 0}`} tone="purple" />
      </section>

      <section className="grid gap-4 rounded-lg border border-line bg-white p-4 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Repository Files</h2>
            <p className="mt-1 text-xs text-zinc-500">Branch: {analysisBranch}</p>
          </div>
          <select
            className="h-9 rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-blue-100"
            value={analysisBranch}
            onChange={(event) => setSelectedBranch(event.target.value)}
            aria-label="Repository branch"
          >
            {branches.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2 text-sm md:grid-cols-2">
          {files.slice(0, 8).map((file) => (
            <div key={file.path} className="rounded-md border border-line px-3 py-2">
              <span className="font-medium text-ink">{file.path}</span>
              <span className="ml-2 text-xs text-zinc-500">{file.type}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 rounded-lg border border-line bg-white p-4 shadow-panel">
        <div>
          <h2 className="text-sm font-semibold text-ink">Start Analysis</h2>
          <p className="mt-1 text-sm text-zinc-600">Compare this provider branch against the default branch and scan selected consumers.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <select
            className="h-10 rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-blue-100"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            aria-label="Project"
          >
            <option value="">Select project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          <select
            className="h-10 rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-blue-100"
            value={analysisBranch}
            onChange={(event) => setSelectedBranch(event.target.value)}
            aria-label="Provider branch"
          >
            {branches.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          {consumerRepositories.map((consumer) => (
            <label key={consumer.id} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={consumerIds.includes(consumer.id)}
                onChange={(event) => {
                  setConsumerIds((current) =>
                    event.target.checked ? [...current, consumer.id] : current.filter((id) => id !== consumer.id)
                  );
                }}
              />
              <span className="font-medium text-ink">{consumer.fullName}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            icon={<Play className="h-4 w-4" aria-hidden />}
            disabled={!projectId || consumerIds.length === 0 || start.isPending}
            onClick={() =>
              start.mutate({
                projectId,
                providerRepositoryId: repository.id,
                providerBranch: analysisBranch,
                consumerRepositoryIds: consumerIds
              })
            }
          >
            Analyze
          </Button>
          {start.data && (
            <Link className="inline-flex items-center gap-1 text-sm font-medium text-accent" href={`/github/analysis/${start.data.id}`}>
              <ShieldCheck className="h-4 w-4" aria-hidden />
              Open analysis
            </Link>
          )}
          {start.error && <span className="text-sm text-danger">{getErrorMessage(start.error, 'Analysis failed.')}</span>}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: 'blue' | 'green' | 'amber' | 'purple' }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <div className="mt-2">
        <StatusBadge tone={tone}>{value}</StatusBadge>
      </div>
    </div>
  );
}

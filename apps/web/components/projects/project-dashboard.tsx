'use client';

import Link from 'next/link';
import { AlertTriangle, Bot, Boxes, Braces, GitCompareArrows, GitPullRequest, Plus, Server, Settings, Users, Wrench } from 'lucide-react';
import { ConsumerManager } from '@/components/consumers/consumer-manager';
import { ProviderManager } from '@/components/providers/provider-manager';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAiStatus, useAiSummary } from '@/hooks/use-ai';
import { useProject } from '@/hooks/use-projects';
import { formatDate } from '@/lib/utils';

export function ProjectDashboard({ projectId }: { projectId: string }) {
  const { data: project, isLoading, isError } = useProject(projectId);
  const { data: aiStatus } = useAiStatus();
  const { data: aiSummary } = useAiSummary();

  if (isLoading) {
    return <LoadingPanel label="Loading project..." />;
  }

  if (isError || !project) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Project could not be loaded.
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-ink">{project.name}</h1>
            <StatusBadge tone={healthTone(project.health?.status)}>{project.health?.status ?? 'UNKNOWN'}</StatusBadge>
          </div>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600">
            {project.description || 'No project description provided.'}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Created {formatDate(project.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/projects/${project.id}/providers`}>
            <Button variant="primary" icon={<Plus className="h-4 w-4" aria-hidden />}>
              Add API Provider
            </Button>
          </Link>
          <Link href={`/projects/${project.id}/contracts`}>
            <Button icon={<Braces className="h-4 w-4" aria-hidden />}>Contracts</Button>
          </Link>
          <Link href={`/projects/${project.id}/consumers`}>
            <Button icon={<Plus className="h-4 w-4" aria-hidden />}>Add Consumer</Button>
          </Link>
          <Link href={`/projects/${project.id}/github`}>
            <Button icon={<GitPullRequest className="h-4 w-4" aria-hidden />}>GitHub</Button>
          </Link>
          <Link href={`/projects/${project.id}/analyses`}>
            <Button icon={<GitCompareArrows className="h-4 w-4" aria-hidden />}>Analyses</Button>
          </Link>
          <Link href={`/projects/${project.id}/settings`}>
            <Button icon={<Settings className="h-4 w-4" aria-hidden />}>Settings</Button>
          </Link>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Metric label="API Providers" value={project.providers.length} icon={<Server className="h-4 w-4" />} />
        <Metric label="Consumers" value={project.consumers.length} icon={<Users className="h-4 w-4" />} />
        <Metric label="Contracts" value={project.contractCount} icon={<Braces className="h-4 w-4" />} />
        <Metric label="Breaking Changes" value={project.breakingChangeCount} icon={<AlertTriangle className="h-4 w-4" />} />
        <Metric label="Affected Consumers" value={project.affectedConsumerCount} icon={<Users className="h-4 w-4" />} />
        <Metric label="Affected Files" value={project.affectedFileCount} icon={<Boxes className="h-4 w-4" />} />
      </section>

      <section className="grid gap-3 md:grid-cols-4">
        <WorkflowMetric label="Health" value={project.health?.message ?? 'No recent analysis.'} tone={healthTone(project.health?.status)} />
        <WorkflowMetric label="Latest Analysis" value={project.latestAnalysis ? project.latestAnalysis.status : 'No analysis'} tone={project.latestAnalysis?.status === 'FAILED' ? 'red' : project.latestAnalysis ? 'blue' : 'neutral'} />
        <WorkflowMetric label="Pending Repairs" value={`${project.pendingRepairCount ?? 0}`} tone={(project.pendingRepairCount ?? 0) > 0 ? 'amber' : 'green'} />
        <WorkflowMetric label="Draft PRs" value={`${project.draftPullRequestCount ?? 0}`} tone={(project.draftPullRequestCount ?? 0) > 0 ? 'blue' : 'neutral'} />
      </section>

      <section className="grid gap-3 lg:grid-cols-[1.2fr_2fr]">
        <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">AI Status</h2>
            <Bot className="h-4 w-4 text-zinc-500" aria-hidden />
          </div>
          <p className="mt-3 text-sm font-medium text-ink">
            {aiStatus?.available ? 'Available' : 'AI unavailable'}
          </p>
          <p className="mt-1 text-sm text-zinc-600">
            {aiStatus?.available
              ? `Model: ${aiStatus.model}`
              : aiStatus?.reason ?? 'Start Ollama to enable repair analysis.'}
          </p>
          <p className="mt-3 text-xs text-zinc-500">AI processing is running locally.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="AI Runs" value={aiSummary?.totalRuns ?? 0} icon={<Bot className="h-4 w-4" />} />
          <Metric label="Repair Proposals" value={aiSummary?.repairProposals ?? 0} icon={<Wrench className="h-4 w-4" />} />
          <Metric label="Approved" value={aiSummary?.approvedProposals ?? 0} icon={<Wrench className="h-4 w-4" />} />
          <Metric label="Rejected" value={aiSummary?.rejectedProposals ?? 0} icon={<Wrench className="h-4 w-4" />} />
        </div>
      </section>

      <ProviderManager projectId={project.id} compact />
      <ConsumerManager projectId={project.id} compact />

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Provider And Consumer Map</h2>
        <div className="mt-4 grid gap-4 text-sm lg:grid-cols-[1fr_2fr]">
          <div className="rounded-md border border-line bg-zinc-50 p-3">
            <p className="text-xs font-semibold uppercase text-zinc-500">Providers</p>
            <div className="mt-2 grid gap-2">
              {project.providers.length > 0 ? project.providers.map((provider) => (
                <span key={provider.id} className="font-medium text-ink">{provider.name}</span>
              )) : <span className="text-zinc-600">No provider configured.</span>}
            </div>
          </div>
          <div className="rounded-md border border-line bg-zinc-50 p-3">
            <p className="text-xs font-semibold uppercase text-zinc-500">Consumers</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {project.consumers.length > 0 ? project.consumers.map((consumer) => (
                <StatusBadge key={consumer.id} tone="blue">{consumer.name}</StatusBadge>
              )) : <span className="text-zinc-600">No consumers configured.</span>}
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <ActivityPanel title="Recent Contract Changes">
          {project.recentContractChanges.length > 0 ? (
            project.recentContractChanges.map((change) => (
              <div key={change.id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-medium text-ink">{change.summary}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {change.method && change.path ? `${change.method} ${change.path}` : change.category}
                  </p>
                </div>
                <StatusBadge tone={change.breaking ? 'red' : 'green'}>
                  {change.severity}
                </StatusBadge>
              </div>
            ))
          ) : (
            <p className="text-sm text-zinc-600">Compare contract versions to see recent changes.</p>
          )}
        </ActivityPanel>
        <ActivityPanel title="Recent Findings">
          {project.recentFindings.length > 0 ? (
            project.recentFindings.map((finding) => (
              <div key={finding.id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-medium text-ink">{finding.title}</p>
                  <p className="mt-1 text-xs text-zinc-500">{finding.status}</p>
                </div>
                <StatusBadge tone={finding.status === 'OPEN' ? 'red' : 'green'}>
                  {finding.severity}
                </StatusBadge>
              </div>
            ))
          ) : (
            <p className="text-sm text-zinc-600">Breaking contract changes will create findings here.</p>
          )}
        </ActivityPanel>
      </section>

      <ActivityPanel title="Project Activity">
        {project.activity && project.activity.length > 0 ? (
          project.activity.map((item) => (
            <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-2">
              <div>
                <p className="font-medium text-ink">{item.title}</p>
                <p className="mt-1 text-sm text-zinc-600">{item.message}</p>
              </div>
              <StatusBadge tone={activityTone(item.result)}>{item.result}</StatusBadge>
            </div>
          ))
        ) : (
          <p className="py-2 text-sm text-zinc-600">No project activity yet.</p>
        )}
      </ActivityPanel>
    </div>
  );
}

function Metric({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-zinc-600">{label}</p>
        <span className="text-zinc-500">{icon}</span>
      </div>
      <p className="mt-3 text-3xl font-semibold text-ink">{value}</p>
    </div>
  );
}

function WorkflowMetric({ label, value, tone }: { label: string; value: string; tone: 'blue' | 'green' | 'amber' | 'red' | 'neutral' }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <div className="mt-2">
        <StatusBadge tone={tone}>{value}</StatusBadge>
      </div>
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

function activityTone(result: string) {
  if (result === 'SUCCESS') {
    return 'green' as const;
  }
  if (result === 'WARNING') {
    return 'amber' as const;
  }
  if (result === 'FAILED') {
    return 'red' as const;
  }
  return 'blue' as const;
}

function ActivityPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-white shadow-panel">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
      </div>
      <div className="divide-y divide-line px-4 py-2">{children}</div>
    </section>
  );
}

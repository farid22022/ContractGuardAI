'use client';

import { Activity, Bot, Boxes, Database, GitPullRequest, HardDrive, Server, ShieldCheck } from 'lucide-react';
import { ComponentType, ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { usePlatformMetrics, useSystemHealth } from '@/hooks/use-system';

export function SystemHealthPage() {
  const health = useSystemHealth();
  const metrics = usePlatformMetrics();

  if (health.isLoading || metrics.isLoading) {
    return (
      <AppShell>
        <LoadingPanel label="Loading system health..." />
      </AppShell>
    );
  }

  const components = health.data?.components;

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-ink">System Health</h1>
            <p className="mt-1 text-sm text-zinc-600">Production controls, queue status, and reliability metrics.</p>
          </div>
          <StatusBadge tone={health.data?.status === 'ok' ? 'green' : 'amber'}>
            {health.data?.status === 'ok' ? 'Operational' : 'Degraded'}
          </StatusBadge>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <ComponentTile icon={Server} label="Backend" ok={components?.backend.ok} detail="API process responding" />
          <ComponentTile icon={Database} label="Database" ok={components?.database.ok} detail={components?.database.reason ?? 'Connection ready'} />
          <ComponentTile
            icon={Boxes}
            label="Worker"
            ok={components?.worker.ok}
            detail={`${components?.worker.queue.active ?? 0} active, ${components?.worker.queue.queued ?? 0} queued`}
          />
          <ComponentTile
            icon={ShieldCheck}
            label="Docker"
            ok={components?.docker.ok}
            detail={components?.docker.mocked ? 'Mock sandbox active' : components?.docker.version ?? components?.docker.reason ?? 'Unavailable'}
          />
          <ComponentTile icon={Bot} label="Ollama" ok={components?.ollama.ok} detail={components?.ollama.reason ?? components?.ollama.model ?? 'Ready'} />
          <ComponentTile
            icon={GitPullRequest}
            label="GitHub"
            ok={components?.github.ok}
            detail={components?.github.connected ? 'Connected' : components?.github.reason ?? 'Not connected'}
          />
          <ComponentTile
            icon={HardDrive}
            label="Storage"
            ok={components?.storage.ok}
            detail={typeof components?.storage.usedPercent === 'number' ? `${components.storage.usedPercent}% used` : components?.storage.reason ?? 'Unknown'}
          />
          <ComponentTile
            icon={Activity}
            label="Queue Capacity"
            ok={(metrics.data?.queue.active ?? 0) <= (metrics.data?.queue.concurrency ?? 1)}
            detail={`${metrics.data?.queue.concurrency ?? 1} concurrent validation slot${metrics.data?.queue.concurrency === 1 ? '' : 's'}`}
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <MetricPanel
            title="Analysis"
            rows={[
              ['Total', metrics.data?.analyses.total],
              ['Successful', metrics.data?.analyses.successful],
              ['Failed', metrics.data?.analyses.failed],
              ['Success rate', `${metrics.data?.analyses.successRate ?? 0}%`],
              ['Average time', duration(metrics.data?.analyses.averageDurationMs)]
            ]}
          />
          <MetricPanel
            title="AI and Validation"
            rows={[
              ['AI runs', metrics.data?.ai.totalRuns],
              ['Average AI time', duration(metrics.data?.ai.averageDurationMs)],
              ['Validation runs', metrics.data?.validation.totalRuns],
              ['Verified repairs', metrics.data?.validation.verifiedRepairs],
              ['Validation success', `${metrics.data?.validation.successRate ?? 0}%`]
            ]}
          />
          <MetricPanel
            title="Delivery"
            rows={[
              ['Breaking changes', metrics.data?.contract.breakingChanges],
              ['Draft PRs created', metrics.data?.pullRequests.created],
              ['PR success rate', `${metrics.data?.pullRequests.successRate ?? 0}%`],
              ['Queued jobs', metrics.data?.queue.queued],
              ['Active jobs', metrics.data?.queue.active]
            ]}
          />
        </div>
      </div>
    </AppShell>
  );
}

type ComponentTileProps = {
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  label: string;
  ok?: boolean;
  detail: string;
};

function ComponentTile({ icon: Icon, label, ok, detail }: ComponentTileProps) {
  return (
    <div className="rounded-md border border-line bg-white p-4 shadow-panel">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-zinc-100 text-zinc-700">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">{label}</p>
            <p className="mt-1 text-xs text-zinc-500">{detail}</p>
          </div>
        </div>
        <StatusBadge tone={ok ? 'green' : 'amber'}>{ok ? 'Healthy' : 'Check'}</StatusBadge>
      </div>
    </div>
  );
}

function MetricPanel({ title, rows }: { title: string; rows: Array<[string, ReactNode]> }) {
  return (
    <section className="rounded-md border border-line bg-white p-4 shadow-panel">
      <h2 className="text-sm font-semibold uppercase text-zinc-500">{title}</h2>
      <dl className="mt-4 space-y-3">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 border-b border-line pb-2 last:border-b-0 last:pb-0">
            <dt className="text-sm text-zinc-600">{label}</dt>
            <dd className="text-sm font-semibold text-ink">{value ?? 0}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function duration(value: number | null | undefined) {
  if (!value) {
    return '0 ms';
  }
  if (value < 1000) {
    return `${value} ms`;
  }
  return `${Math.round(value / 100) / 10}s`;
}

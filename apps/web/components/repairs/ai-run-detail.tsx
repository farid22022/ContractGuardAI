'use client';

import Link from 'next/link';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAiRun } from '@/hooks/use-ai';
import { formatDate } from '@/lib/utils';

export function AiRunDetail({ aiRunId }: { aiRunId: string }) {
  const { data: run, isLoading, isError } = useAiRun(aiRunId);

  if (isLoading) {
    return <LoadingPanel label="Loading AI run..." />;
  }

  if (isError || !run) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        AI run could not be loaded.
      </div>
    );
  }

  const proposal = run.repairProposals?.[0];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/impacts/${run.impactId}`} className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Impact
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-ink">AI Run</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Local model: {run.model}. Prompt version: {run.promptVersion}.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge tone={runTone(run.status)}>{run.status}</StatusBadge>
            {run.durationMs !== null && <StatusBadge>{run.durationMs} ms</StatusBadge>}
          </div>
        </div>
        {proposal && (
          <Link href={`/repair-proposals/${proposal.id}`}>
            <Button icon={<ExternalLink className="h-4 w-4" aria-hidden />}>Repair Proposal</Button>
          </Link>
        )}
      </div>

      <section className="grid gap-3 rounded-lg border border-line bg-white p-4 shadow-panel sm:grid-cols-2 xl:grid-cols-4">
        <Info label="Started" value={run.startedAt ? formatDate(run.startedAt) : 'Pending'} />
        <Info label="Completed" value={run.completedAt ? formatDate(run.completedAt) : 'Pending'} />
        <Info label="Temperature" value={run.temperature === null ? 'Default' : String(run.temperature)} />
        <Info label="Tokens" value={run.totalTokens === null ? 'Unavailable' : String(run.totalTokens)} />
      </section>

      {run.errorMessage && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {run.errorMessage}
        </div>
      )}

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Tasks</h2>
        </div>
        <div className="divide-y divide-line">
          {run.tasks && run.tasks.length > 0 ? (
            run.tasks.map((task) => (
              <div key={task.id} className="grid gap-2 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-ink">{task.taskType}</span>
                  <StatusBadge tone={runTone(task.status)}>{task.status}</StatusBadge>
                </div>
                {task.outputSummary && <p className="text-zinc-600">{task.outputSummary}</p>}
                {task.errorMessage && <p className="text-danger">{task.errorMessage}</p>}
                <p className="text-xs text-zinc-500">
                  {task.durationMs !== null ? `${task.durationMs} ms` : 'Waiting'}
                </p>
              </div>
            ))
          ) : (
            <div className="px-4 py-6 text-sm text-zinc-600">No task activity yet.</div>
          )}
        </div>
      </section>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Reproducibility</h2>
        <div className="mt-3 grid gap-3 text-sm text-zinc-600">
          <Info label="Input hash" value={run.inputHash ?? 'Pending'} />
          <Info label="Output hash" value={run.outputHash ?? 'Pending'} />
        </div>
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <p className="mt-1 break-all font-medium text-ink">{value}</p>
    </div>
  );
}

function runTone(status: string) {
  if (status === 'COMPLETED') {
    return 'green' as const;
  }
  if (status === 'FAILED' || status === 'TIMEOUT' || status === 'CANCELLED') {
    return 'red' as const;
  }
  if (status === 'PENDING' || status === 'RUNNING') {
    return 'blue' as const;
  }
  return 'neutral' as const;
}

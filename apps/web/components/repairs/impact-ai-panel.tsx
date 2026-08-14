'use client';

import Link from 'next/link';
import { Bot, ExternalLink, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAiStatus, useAnalyzeImpact, useImpactAiRuns } from '@/hooks/use-ai';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export function ImpactAiPanel({ impactId }: { impactId: string }) {
  const { data: status } = useAiStatus();
  const { data: runs, isLoading } = useImpactAiRuns(impactId);
  const analyze = useAnalyzeImpact(impactId);
  const activeRun = runs?.find((run) => run.status === 'PENDING' || run.status === 'RUNNING');
  const latestRun = runs?.[0];
  const latestProposal = runs
    ?.flatMap((run) => run.repairProposals ?? [])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const canAnalyze = status?.available !== false && !activeRun && !analyze.isPending;

  return (
    <section className="rounded-lg border border-line bg-white shadow-panel">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">AI Analysis</h2>
          <p className="mt-1 text-sm text-zinc-600">AI processing is running locally.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {latestProposal && (
            <Link href={`/repair-proposals/${latestProposal.id}`}>
              <Button icon={<ExternalLink className="h-4 w-4" aria-hidden />}>View AI Analysis</Button>
            </Link>
          )}
          <Button
            variant="primary"
            disabled={!canAnalyze}
            icon={activeRun || analyze.isPending ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
            onClick={() => analyze.mutate(Boolean(latestRun))}
          >
            {activeRun || analyze.isPending
              ? 'Analyzing...'
              : latestRun
                ? 'Run Again'
                : 'Analyze with Local AI'}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 p-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Bot className="h-4 w-4 text-zinc-500" aria-hidden />
          {status?.available ? (
            <>
              <StatusBadge tone="green">Available</StatusBadge>
              <span className="text-zinc-600">Model: {status.model}</span>
            </>
          ) : (
            <>
              <StatusBadge tone="amber">Unavailable</StatusBadge>
              <span className="text-zinc-600">
                {status?.reason ?? 'Start Ollama and try again.'}
              </span>
            </>
          )}
        </div>

        {analyze.isError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">
            {getErrorMessage(analyze.error, 'Local AI analysis could not be started.')}
          </div>
        )}

        <div className="rounded-md border border-line">
          <div className="border-b border-line bg-zinc-50 px-3 py-2 text-xs font-semibold uppercase text-zinc-500">
            AI Runs
          </div>
          {isLoading ? (
            <div className="px-3 py-4 text-sm text-zinc-600">Loading runs...</div>
          ) : runs && runs.length > 0 ? (
            <div className="divide-y divide-line">
              {runs.slice(0, 5).map((run) => (
                <Link
                  key={run.id}
                  href={`/ai-runs/${run.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-sm hover:bg-zinc-50"
                >
                  <span>
                    <span className="font-medium text-ink">{run.model}</span>
                    <span className="ml-2 text-zinc-500">{formatDate(run.createdAt)}</span>
                  </span>
                  <StatusBadge tone={runTone(run.status)}>{run.status}</StatusBadge>
                </Link>
              ))}
            </div>
          ) : (
            <div className="px-3 py-4 text-sm text-zinc-600">No AI runs yet.</div>
          )}
        </div>

        {latestRun?.errorMessage && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {latestRun.errorMessage}
          </div>
        )}
      </div>
    </section>
  );
}

function runTone(status: string) {
  if (status === 'COMPLETED') {
    return 'green' as const;
  }
  if (status === 'FAILED' || status === 'TIMEOUT' || status === 'CANCELLED') {
    return 'red' as const;
  }
  return 'blue' as const;
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Download, GitPullRequest, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useCreateGitHubPullRequest, useGitHubAnalysis } from '@/hooks/use-github';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export function GitHubAnalysisDetail({ analysisId }: { analysisId: string }) {
  const { data: analysis, isLoading } = useGitHubAnalysis(analysisId);
  const createPr = useCreateGitHubPullRequest();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  if (isLoading || !analysis) {
    return <LoadingPanel label="Loading analysis..." />;
  }
  const steps = analysis.steps ?? [];
  const finishedSteps = steps.filter((step) => ['PASSED', 'SKIPPED', 'FAILED'].includes(step.status)).length;
  const progress = steps.length > 0 ? Math.round((finishedSteps / steps.length) * 100) : 0;

  return (
    <div className="grid gap-5">
      <div>
        <Link href="/analyses" className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Analysis
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-ink">{analysis.providerRepository?.fullName ?? 'GitHub analysis'}</h1>
            <p className="mt-1 text-sm text-zinc-600">{analysis.summary ?? analysis.errorMessage ?? 'Analysis status is updating.'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              icon={<Download className="h-4 w-4" aria-hidden />}
              disabled={exporting}
              onClick={() => downloadAnalysisReport(analysis.id, 'json', setExporting, setExportError)}
            >
              JSON
            </Button>
            <Button
              variant="ghost"
              icon={<Download className="h-4 w-4" aria-hidden />}
              disabled={exporting}
              onClick={() => downloadAnalysisReport(analysis.id, 'markdown', setExporting, setExportError)}
            >
              Markdown
            </Button>
            <StatusBadge tone={analysis.status === 'COMPLETED' ? 'green' : analysis.status === 'FAILED' ? 'red' : 'blue'}>{analysis.status}</StatusBadge>
          </div>
        </div>
        {exportError && <p className="mt-2 text-sm text-danger">{exportError}</p>}
      </div>

      <section className="grid gap-3 md:grid-cols-4">
        <Metric label="Provider Branch" value={analysis.providerBranch} />
        <Metric label="Repair Proposals" value={`${analysis.repairProposals?.length ?? 0}`} />
        <Metric label="Started" value={analysis.startedAt ? formatDate(analysis.startedAt) : 'Queued'} />
        <Metric label="Duration" value={analysis.durationMs ? `${analysis.durationMs} ms` : '-'} />
      </section>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Analysis Progress</h2>
          <StatusBadge tone={analysis.status === 'FAILED' ? 'red' : analysis.status === 'COMPLETED' ? 'green' : 'blue'}>
            {progress}%
          </StatusBadge>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Workflow</h2>
        </div>
        <div className="grid gap-2 p-4">
          {steps.map((step) => (
            <div key={step.id} className="flex items-start gap-3 rounded-md border border-line px-3 py-2 text-sm">
              {step.status === 'PASSED' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" aria-hidden />
              ) : step.status === 'FAILED' ? (
                <XCircle className="mt-0.5 h-4 w-4 text-red-600" aria-hidden />
              ) : (
                <span className="mt-1 h-2.5 w-2.5 rounded-full bg-blue-500" />
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{step.name.replaceAll('_', ' ')}</span>
                  <StatusBadge tone={step.status === 'PASSED' ? 'green' : step.status === 'FAILED' ? 'red' : 'neutral'}>{step.status}</StatusBadge>
                </div>
                {step.summary && <p className="mt-1 text-zinc-600">{step.summary}</p>}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Repair Proposals</h2>
        </div>
        <div className="divide-y divide-line">
          {(analysis.repairProposals ?? []).length > 0 ? (
            analysis.repairProposals?.map((proposal) => (
              <div key={proposal.id} className="grid gap-3 px-4 py-3 text-sm md:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link className="font-medium text-ink hover:text-accent" href={`/repair-proposals/${proposal.id}`}>
                      {proposal.title}
                    </Link>
                    <StatusBadge tone={proposal.status === 'APPROVED' ? 'green' : proposal.status === 'REJECTED' ? 'red' : 'amber'}>{proposal.status}</StatusBadge>
                  </div>
                  <p className="mt-1 text-zinc-600">{proposal.summary}</p>
                  <p className="mt-1 text-xs text-zinc-500">{proposal.originalFilePath}</p>
                </div>
                <Button
                  icon={<GitPullRequest className="h-4 w-4" aria-hidden />}
                  disabled={createPr.isPending}
                  onClick={() => createPr.mutate({ analysisId: analysis.id, repairProposalId: proposal.id })}
                >
                  Draft PR
                </Button>
              </div>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-zinc-600">No repair proposals were created for this analysis.</div>
          )}
        </div>
      </section>

      {createPr.data && (
        <Link className="font-medium text-accent" href={`/pull-requests/${createPr.data.id}`}>
          Draft pull request created: #{createPr.data.githubPrNumber}
        </Link>
      )}
      {createPr.error && <p className="text-sm text-danger">{getErrorMessage(createPr.error, 'Draft PR could not be created yet.')}</p>}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <p className="mt-2 text-sm font-medium text-ink">{value}</p>
    </div>
  );
}

async function downloadAnalysisReport(
  analysisId: string,
  format: 'json' | 'markdown',
  setExporting: (value: boolean) => void,
  setExportError: (value: string | null) => void
) {
  try {
    setExporting(true);
    setExportError(null);
    const response = await api.get<Blob>(`/github/analysis/${analysisId}/report`, {
      params: { format },
      responseType: 'blob'
    });
    const extension = format === 'markdown' ? 'md' : 'json';
    const type = format === 'markdown' ? 'text/markdown;charset=utf-8' : 'application/json';
    const blob = new Blob([response.data], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `contractguard-analysis-${analysisId}.${extension}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    setExportError(getErrorMessage(error, 'Analysis report could not be exported.'));
  } finally {
    setExporting(false);
  }
}

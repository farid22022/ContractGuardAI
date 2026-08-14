'use client';

import Link from 'next/link';
import { ArrowLeft, Download, ExternalLink, GitPullRequest, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import {
  useCancelRepairRun,
  useRepairRun,
  useRepairRunReport
} from '@/hooks/use-validation';
import { useCreateDraftPullRequest, useGitHubPullRequests } from '@/hooks/use-github';
import { RepairRun, ValidationRunStatus } from '@/types';

const orderedStages = [
  'SETUP',
  'BASELINE',
  'INSTALL',
  'PATCH',
  'TYPECHECK',
  'LINT',
  'TEST',
  'BUILD',
  'CONTRACT_TEST',
  'PACT_TEST',
  'POST_SCAN',
  'VERIFY',
  'CLEANUP'
];

export function RepairRunDetail({ runId }: { runId: string }) {
  const { data: run, isLoading, isError } = useRepairRun(runId);
  const { data: report } = useRepairRunReport(runId);
  const { data: pullRequests = [] } = useGitHubPullRequests();
  const cancel = useCancelRepairRun(runId);
  const createPr = useCreateDraftPullRequest(runId);

  if (isLoading) {
    return <LoadingPanel label="Loading repair validation..." />;
  }

  if (isError || !run) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Repair run could not be loaded.
      </div>
    );
  }

  const stages = orderedStages.map((stage) => run.validationRuns?.find((item) => item.stage === stage));
  const existingPr = pullRequests.find((pr) => pr.repairRunId === run.id) ?? createPr.data;
  const canCreatePr = run.status === 'COMPLETED' && run.repairVerification?.status === 'VERIFIED' && !existingPr;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/validation" className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Validation
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-ink">{run.repairProposal?.title ?? 'Repair Run'}</h1>
          <p className="mt-1 text-sm text-zinc-600">
            {run.consumer?.name ?? 'Consumer'} / {formatDate(run.createdAt)}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge tone={runTone(run)}>{run.repairVerification?.status ?? run.status}</StatusBadge>
            {run.patchApplication && <StatusBadge tone={patchTone(run.patchApplication.status)}>{run.patchApplication.status}</StatusBadge>}
            {run.repairImpactResult && <StatusBadge tone={run.repairImpactResult.status === 'RESOLVED' ? 'green' : 'red'}>Post-scan {run.repairImpactResult.status}</StatusBadge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/repair-proposals/${run.repairProposalId}`}>
            <Button>Proposal</Button>
          </Link>
          {existingPr ? (
            <a href={existingPr.url} target="_blank" rel="noreferrer">
              <Button variant="primary" icon={<ExternalLink className="h-4 w-4" aria-hidden />}>
                Draft PR #{existingPr.githubPrNumber}
              </Button>
            </a>
          ) : (
            <Button
              variant="primary"
              disabled={!canCreatePr || createPr.isPending}
              icon={<GitPullRequest className="h-4 w-4" aria-hidden />}
              onClick={() => createPr.mutate()}
            >
              Create Draft PR
            </Button>
          )}
          <Button
            variant="danger"
            disabled={!['PENDING', 'PREPARING'].includes(run.status) || cancel.isPending}
            icon={<X className="h-4 w-4" aria-hidden />}
            onClick={() => cancel.mutate()}
          >
            Cancel
          </Button>
        </div>
      </div>

      {cancel.error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">
          {getErrorMessage(cancel.error, 'Validation could not be cancelled.')}
        </div>
      )}

      {createPr.error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">
          {getErrorMessage(createPr.error, 'Draft pull request could not be created.')}
        </div>
      )}

      <section className="grid gap-3 md:grid-cols-4">
        <Metric label="Verification" value={run.repairVerification?.status ?? 'NOT_VALIDATED'} />
        <Metric label="Score" value={`${run.repairVerification?.score ?? 0}%`} />
        <Metric label="Patch" value={run.patchApplication?.status ?? 'PENDING'} />
        <Metric label="Duration" value={run.durationMs ? `${Math.round(run.durationMs / 1000)}s` : 'Running'} />
      </section>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Progress</h2>
        <div className="mt-4 grid gap-2">
          {stages.map((stage, index) => (
            <div key={`${orderedStages[index]}-${index}`} className="grid gap-3 rounded-md border border-line p-3 text-sm md:grid-cols-[180px_120px_1fr]">
              <span className="font-medium text-ink">{stage?.stage ?? orderedStages[index]}</span>
              <StatusBadge tone={stageTone(stage?.status)}>{stage?.status ?? 'PENDING'}</StatusBadge>
              <span className="text-zinc-600">{stage?.summary ?? 'Waiting'}</span>
            </div>
          ))}
        </div>
      </section>

      {report && (
        <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Validation Report</h2>
            <a
              className="inline-flex items-center gap-1 text-sm font-medium text-accent"
              href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(report, null, 2))}`}
              download={`repair-run-${run.id}.json`}
            >
              <Download className="h-4 w-4" aria-hidden />
              JSON
            </a>
          </div>
          <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-zinc-950 p-3 text-xs leading-5 text-zinc-100">
            {JSON.stringify(report, null, 2)}
          </pre>
        </section>
      )}

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Stage Logs</h2>
        </div>
        <div className="divide-y divide-line">
          {run.validationRuns && run.validationRuns.length > 0 ? (
            run.validationRuns.map((stage) => (
              <details key={stage.id} className="group p-4 text-sm" open={stage.status === 'FAILED' || stage.status === 'TIMEOUT'}>
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-medium text-ink">
                  {stage.stage}
                  <StatusBadge tone={stageTone(stage.status)}>{stage.status}</StatusBadge>
                  {stage.exitCode !== null && <span className="text-zinc-500">exit {stage.exitCode}</span>}
                </summary>
                <div className="mt-3 grid gap-3">
                  {stage.command && <code className="rounded bg-zinc-100 px-2 py-1 text-xs text-zinc-700">{stage.command}</code>}
                  {stage.stdout && (
                    <pre className="max-h-72 overflow-auto rounded-md bg-zinc-950 p-3 text-xs text-zinc-100">
                      {stage.stdout}
                    </pre>
                  )}
                  {stage.stderr && (
                    <pre className="max-h-72 overflow-auto rounded-md bg-red-950 p-3 text-xs text-red-50">
                      {stage.stderr}
                    </pre>
                  )}
                </div>
              </details>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-zinc-600">No stage logs yet.</div>
          )}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <p className="mt-2 text-lg font-semibold text-ink">{value}</p>
    </div>
  );
}

function runTone(run: RepairRun) {
  if (run.repairVerification?.status === 'VERIFIED' || run.status === 'COMPLETED') {
    return 'green' as const;
  }
  if (run.repairVerification?.status === 'PARTIALLY_VERIFIED') {
    return 'amber' as const;
  }
  if (run.status === 'FAILED' || run.status === 'TIMEOUT' || run.status === 'CANCELLED' || run.status === 'CLEANUP_FAILED') {
    return 'red' as const;
  }
  return 'blue' as const;
}

function patchTone(status: string) {
  if (status === 'APPLIED') {
    return 'green' as const;
  }
  if (status === 'REJECTED' || status === 'FAILED') {
    return 'red' as const;
  }
  return 'blue' as const;
}

function stageTone(status?: ValidationRunStatus) {
  if (status === 'PASSED') {
    return 'green' as const;
  }
  if (status === 'SKIPPED') {
    return 'amber' as const;
  }
  if (status === 'FAILED' || status === 'TIMEOUT') {
    return 'red' as const;
  }
  return 'blue' as const;
}

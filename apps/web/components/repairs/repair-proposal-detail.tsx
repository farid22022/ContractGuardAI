'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Check, Play, X } from 'lucide-react';
import { BreakingBadge, SeverityBadge } from '@/components/contracts/change-badges';
import { ValuePreview } from '@/components/contracts/value-preview';
import { ConfidenceBadge } from '@/components/scanner/confidence-badge';
import { SourceSnippet } from '@/components/scanner/source-snippet';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  useApproveRepairProposal,
  useRejectRepairProposal,
  useRepairProposal
} from '@/hooks/use-ai';
import {
  useProposalRepairRuns,
  useStartRepairValidation
} from '@/hooks/use-validation';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { DiffViewer } from './diff-viewer';

export function RepairProposalDetail({ proposalId }: { proposalId: string }) {
  const { data: proposal, isLoading, isError } = useRepairProposal(proposalId);
  const { data: repairRuns } = useProposalRepairRuns(proposalId);
  const approve = useApproveRepairProposal(proposalId);
  const reject = useRejectRepairProposal(proposalId);
  const validate = useStartRepairValidation(proposalId);
  const [reason, setReason] = useState('');

  if (isLoading) {
    return <LoadingPanel label="Loading repair proposal..." />;
  }

  if (isError || !proposal || !proposal.impact) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Repair proposal could not be loaded.
      </div>
    );
  }

  const impact = proposal.impact;
  const change = impact.contractChange;
  const reviewable = proposal.status === 'PROPOSED';
  const approvable = reviewable && !proposal.isStale;
  const error = approve.error ?? reject.error ?? validate.error;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/impacts/${proposal.impactId}`} className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Impact
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-ink">{proposal.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-zinc-600">{proposal.summary}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge tone={proposalTone(proposal.status)}>{proposal.status}</StatusBadge>
            {proposal.isStale && <StatusBadge tone="amber">STALE SOURCE</StatusBadge>}
            <ConfidenceBadge confidence={proposal.confidence} />
            <StatusBadge tone={proposal.risk === 'LOW' ? 'green' : proposal.risk === 'MEDIUM' ? 'amber' : 'red'}>
              {proposal.risk} risk
            </StatusBadge>
          </div>
        </div>
        <Link href={`/ai-runs/${proposal.aiRunId}`}>
          <Button>AI Run</Button>
        </Link>
      </div>

      {proposal.status === 'APPROVED' && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          <p className="font-semibold">Repair proposal approved.</p>
          <p className="mt-1">Patch application and validation are enabled through an isolated repair run.</p>
        </div>
      )}

      {proposal.isStale && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="font-semibold">Source file changed after this proposal was created.</p>
          <p className="mt-1">
            {proposal.staleReason ?? 'Create a new AI repair proposal before reviewing this patch.'}
          </p>
        </div>
      )}

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Breaking Change</h2>
        <div className="mt-3 grid gap-3 text-sm text-zinc-600">
          <div className="flex flex-wrap gap-2">
            <SeverityBadge severity={change.severity} />
            <BreakingBadge breaking={change.breaking} />
            <StatusBadge>{change.changeType}</StatusBadge>
          </div>
          <p className="font-medium text-ink">{change.summary}</p>
          <p>{change.description}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <ValuePreview label="Old value" value={change.oldValue} />
            <ValuePreview label="New value" value={change.newValue} />
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">Static Analysis</h2>
        <div className="mt-3 grid gap-3 text-sm text-zinc-600 md:grid-cols-3">
          <Info label="Consumer" value={impact.consumer?.name ?? 'Consumer'} />
          <Info label="Location" value={`${impact.filePath}:${impact.lineNumber}`} />
          <Info label="Static Confidence" value={impact.confidence} />
        </div>
      </section>

      <SourceSnippet
        filePath={impact.filePath}
        lineNumber={impact.lineNumber}
        snippet={impact.snippet}
        highlight={impact.propertyPath ?? undefined}
      />

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <h2 className="text-sm font-semibold text-ink">AI Analysis And Repair Plan</h2>
        <pre className="mt-3 whitespace-pre-wrap rounded-md bg-zinc-50 p-3 text-sm leading-6 text-zinc-700">
          {proposal.reasoning}
        </pre>
      </section>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Proposed Patch</h2>
          <span className="text-sm text-zinc-600">
            {proposal.validationMessage ?? 'Patch proposal has not been executed or validated yet.'}
          </span>
        </div>
        <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
          <p className="mb-3 text-sm text-zinc-600">
            File: <code className="rounded bg-zinc-100 px-1 py-0.5">{proposal.originalFilePath}</code>
          </p>
          <DiffViewer diff={proposal.diff} />
        </div>
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Suggested Tests</h2>
        </div>
        <div className="divide-y divide-line">
          {proposal.tests && proposal.tests.length > 0 ? (
            proposal.tests.map((test) => (
              <div key={test.id} className="grid gap-3 p-4 text-sm">
                <div className="flex flex-wrap gap-2">
                  <StatusBadge tone="blue">{test.framework}</StatusBadge>
                  <StatusBadge>{test.status}</StatusBadge>
                  <code className="break-all rounded bg-zinc-100 px-1.5 py-1 text-xs text-zinc-700">
                    {test.filePath}
                  </code>
                </div>
                <pre className="overflow-x-auto rounded-md bg-zinc-950 p-3 text-zinc-100">
                  <code>{test.testCode}</code>
                </pre>
                <p className="text-zinc-600">{test.reason}</p>
              </div>
            ))
          ) : (
            <div className="px-4 py-6 text-sm text-zinc-600">No test proposal was created.</div>
          )}
        </div>
      </section>

      <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Review</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Approval stores your decision only. Patch application and validation are not yet enabled.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              disabled={!reviewable || reject.isPending || approve.isPending}
              icon={<X className="h-4 w-4" aria-hidden />}
              onClick={() => reject.mutate(reason || undefined)}
            >
              Reject Proposal
            </Button>
            <Button
              variant="primary"
              disabled={!approvable || approve.isPending || reject.isPending}
              icon={<Check className="h-4 w-4" aria-hidden />}
              onClick={() => approve.mutate()}
            >
              Approve Proposal
            </Button>
          </div>
        </div>
        <textarea
          className="mt-3 min-h-20 w-full rounded-md border border-line px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-blue-100"
          placeholder="Reason for rejection"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          disabled={!reviewable}
        />
        {error && (
          <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">
            {getErrorMessage(error, 'The proposal could not be reviewed.')}
          </div>
        )}
        {proposal.reviews && proposal.reviews.length > 0 && (
          <div className="mt-4 grid gap-2 text-sm text-zinc-600">
            {proposal.reviews.map((review) => (
              <div key={review.id} className="rounded-md bg-zinc-50 p-3">
                <span className="font-medium text-ink">{review.decision}</span>
                <span className="ml-2">{formatDate(review.createdAt)}</span>
                {review.reason && <p className="mt-1">{review.reason}</p>}
              </div>
            ))}
          </div>
        )}
      </section>

      {proposal.status === 'APPROVED' && (
        <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Safe Repair Validation</h2>
              <p className="mt-1 text-sm text-zinc-600">
                ContractGuard copies the consumer into an isolated workspace, applies this patch there, and validates it in Docker.
              </p>
            </div>
            <Button
              variant="primary"
              disabled={Boolean(proposal.isStale) || validate.isPending}
              icon={<Play className="h-4 w-4" aria-hidden />}
              onClick={() => validate.mutate()}
            >
              Validate Repair
            </Button>
          </div>
          {repairRuns && repairRuns.length > 0 && (
            <div className="mt-4 divide-y divide-line rounded-md border border-line">
              {repairRuns.map((run) => (
                <Link
                  key={run.id}
                  href={`/repair-runs/${run.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-sm hover:bg-zinc-50"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={run.status === 'COMPLETED' ? 'green' : run.status === 'FAILED' ? 'red' : 'blue'}>
                      {run.repairVerification?.status ?? run.status}
                    </StatusBadge>
                    <span className="text-zinc-600">{formatDate(run.createdAt)}</span>
                  </div>
                  <span className="text-accent">Open validation</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <p className="mt-1 font-medium text-ink">{value}</p>
    </div>
  );
}

function proposalTone(status: string) {
  if (status === 'APPROVED') {
    return 'green' as const;
  }
  if (status === 'REJECTED' || status === 'INVALID' || status === 'STALE') {
    return 'red' as const;
  }
  if (status === 'SUPERSEDED') {
    return 'amber' as const;
  }
  return 'blue' as const;
}

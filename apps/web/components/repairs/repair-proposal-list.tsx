'use client';

import Link from 'next/link';
import { ExternalLink, Wrench } from 'lucide-react';
import { ConfidenceBadge } from '@/components/scanner/confidence-badge';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useRepairProposals } from '@/hooks/use-ai';
import { formatDate } from '@/lib/utils';

export function RepairProposalList() {
  const { data: proposals, isLoading, isError } = useRepairProposals();

  if (isLoading) {
    return <LoadingPanel label="Loading repair proposals..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Repair proposals could not be loaded.
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Repair Proposals</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Review local AI repair suggestions before any future validation or patch application.
        </p>
      </div>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Proposals</h2>
        </div>
        {proposals && proposals.length > 0 ? (
          <div className="divide-y divide-line">
            {proposals.map((proposal) => (
              <Link
                key={proposal.id}
                href={`/repair-proposals/${proposal.id}`}
                className="grid gap-3 px-4 py-4 text-sm hover:bg-zinc-50 lg:grid-cols-[1fr_auto]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Wrench className="h-4 w-4 text-zinc-500" aria-hidden />
                    <span className="font-medium text-ink">{proposal.title}</span>
                    <StatusBadge tone={proposalTone(proposal.status)}>{proposal.status}</StatusBadge>
                    <ConfidenceBadge confidence={proposal.confidence} />
                  </div>
                  <p className="mt-2 max-w-3xl text-zinc-600">{proposal.summary}</p>
                  <p className="mt-2 text-zinc-500">
                    {proposal.impact?.consumer?.name ?? 'Consumer'} / {proposal.originalFilePath} / {formatDate(proposal.createdAt)}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 self-center text-accent">
                  Open
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="px-4 py-8 text-sm text-zinc-600">
            No repair proposals yet. Open an impacted consumer file and run local AI analysis.
          </div>
        )}
      </section>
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

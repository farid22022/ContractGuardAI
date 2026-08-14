'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { RepairProposalDetail } from '@/components/repairs/repair-proposal-detail';

export default function RepairProposalPage() {
  const { proposalId } = useParams<{ proposalId: string }>();

  return (
    <AppShell>
      <RepairProposalDetail proposalId={proposalId} />
    </AppShell>
  );
}

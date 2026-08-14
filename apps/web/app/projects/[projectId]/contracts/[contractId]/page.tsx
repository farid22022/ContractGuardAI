'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { ContractDetail } from '@/components/contracts/contract-detail';

export default function ContractDetailPage() {
  const { projectId, contractId } = useParams<{ projectId: string; contractId: string }>();

  return (
    <AppShell>
      <ContractDetail projectId={projectId} contractId={contractId} />
    </AppShell>
  );
}

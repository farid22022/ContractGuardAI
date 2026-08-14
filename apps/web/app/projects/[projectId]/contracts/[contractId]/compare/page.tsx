'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { ContractCompare } from '@/components/contracts/contract-compare';

export default function ContractComparePage() {
  const { projectId, contractId } = useParams<{ projectId: string; contractId: string }>();

  return (
    <AppShell>
      <ContractCompare projectId={projectId} contractId={contractId} />
    </AppShell>
  );
}

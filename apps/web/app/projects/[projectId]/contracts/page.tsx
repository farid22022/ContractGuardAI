'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { ContractList } from '@/components/contracts/contract-list';

export default function ProjectContractsPage() {
  const { projectId } = useParams<{ projectId: string }>();

  return (
    <AppShell>
      <ContractList projectId={projectId} />
    </AppShell>
  );
}

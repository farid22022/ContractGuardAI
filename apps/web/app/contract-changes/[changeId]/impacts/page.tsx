'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { ChangeImpacts } from '@/components/scanner/change-impacts';

export default function ChangeImpactsPage() {
  const { changeId } = useParams<{ changeId: string }>();

  return (
    <AppShell>
      <ChangeImpacts changeId={changeId} />
    </AppShell>
  );
}

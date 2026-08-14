'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { FindingDetail } from '@/components/findings/finding-detail';

export default function FindingDetailPage() {
  const { findingId } = useParams<{ findingId: string }>();

  return (
    <AppShell>
      <FindingDetail findingId={findingId} />
    </AppShell>
  );
}

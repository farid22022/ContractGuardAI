'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { ScanDetail } from '@/components/scanner/scan-detail';

export default function ScanPage() {
  const { scanId } = useParams<{ scanId: string }>();

  return (
    <AppShell>
      <ScanDetail scanId={scanId} />
    </AppShell>
  );
}

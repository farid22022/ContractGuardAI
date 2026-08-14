'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { ConsumerScanner } from '@/components/scanner/consumer-scanner';

export default function ConsumerScannerPage() {
  const { projectId, consumerId } = useParams<{ projectId: string; consumerId: string }>();

  return (
    <AppShell>
      <ConsumerScanner projectId={projectId} consumerId={consumerId} />
    </AppShell>
  );
}

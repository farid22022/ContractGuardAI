'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { AiRunDetail } from '@/components/repairs/ai-run-detail';

export default function AiRunPage() {
  const { aiRunId } = useParams<{ aiRunId: string }>();

  return (
    <AppShell>
      <AiRunDetail aiRunId={aiRunId} />
    </AppShell>
  );
}

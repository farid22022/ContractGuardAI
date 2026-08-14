'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ConsumerManager } from '@/components/consumers/consumer-manager';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';

export default function ProjectConsumersPage() {
  const { projectId } = useParams<{ projectId: string }>();

  return (
    <AppShell>
      <div className="grid gap-4">
        <Link href={`/projects/${projectId}`}>
          <Button icon={<ArrowLeft className="h-4 w-4" aria-hidden />}>Back to Project</Button>
        </Link>
        <ConsumerManager projectId={projectId} />
      </div>
    </AppShell>
  );
}

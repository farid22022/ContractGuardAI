'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { ImpactDetail } from '@/components/scanner/impact-detail';

export default function ImpactPage() {
  const { impactId } = useParams<{ impactId: string }>();

  return (
    <AppShell>
      <ImpactDetail impactId={impactId} />
    </AppShell>
  );
}

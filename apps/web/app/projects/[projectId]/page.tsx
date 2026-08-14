'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { ProjectDashboard } from '@/components/projects/project-dashboard';

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();

  return (
    <AppShell>
      <ProjectDashboard projectId={projectId} />
    </AppShell>
  );
}

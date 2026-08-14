'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { ProjectSettings } from '@/components/projects/project-settings';

export default function ProjectSettingsPage() {
  const { projectId } = useParams<{ projectId: string }>();

  return (
    <AppShell>
      <ProjectSettings projectId={projectId} />
    </AppShell>
  );
}

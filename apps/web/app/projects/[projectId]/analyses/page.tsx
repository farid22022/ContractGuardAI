import { ProjectAnalysisList } from '@/components/github/project-analysis-list';
import { AppShell } from '@/components/layout/app-shell';

type ProjectAnalysesPageProps = {
  params: Promise<{ projectId: string }>;
};

export default async function ProjectAnalysesPage({ params }: ProjectAnalysesPageProps) {
  const { projectId } = await params;
  return (
    <AppShell>
      <ProjectAnalysisList projectId={projectId} />
    </AppShell>
  );
}

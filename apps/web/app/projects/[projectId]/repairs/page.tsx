import { ProjectRepairRunList } from '@/components/validation/project-repair-run-list';

type ProjectRepairsPageProps = {
  params: Promise<{ projectId: string }>;
};

export default async function ProjectRepairsPage({ params }: ProjectRepairsPageProps) {
  const { projectId } = await params;
  return <ProjectRepairRunList projectId={projectId} />;
}

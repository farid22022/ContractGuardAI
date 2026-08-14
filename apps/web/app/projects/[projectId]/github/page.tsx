import { ProjectGitHubView } from '@/components/github/project-github-view';

export default async function ProjectGitHubPage({
  params
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <ProjectGitHubView projectId={projectId} />;
}

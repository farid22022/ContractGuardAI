import { GitHubRepositoryDetail } from '@/components/github/github-repository-detail';
import { AppShell } from '@/components/layout/app-shell';

type RepositoryPageProps = {
  params: Promise<{ repositoryId: string }>;
};

export default async function RepositoryPage({ params }: RepositoryPageProps) {
  const { repositoryId } = await params;
  return (
    <AppShell>
      <GitHubRepositoryDetail repositoryId={repositoryId} />
    </AppShell>
  );
}

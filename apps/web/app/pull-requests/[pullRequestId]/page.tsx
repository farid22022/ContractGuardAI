import { GitHubPullRequestDetail } from '@/components/github/github-pull-request-detail';
import { AppShell } from '@/components/layout/app-shell';

type PullRequestPageProps = {
  params: Promise<{ pullRequestId: string }>;
};

export default async function PullRequestDetailPage({ params }: PullRequestPageProps) {
  const { pullRequestId } = await params;
  return (
    <AppShell>
      <GitHubPullRequestDetail pullRequestId={pullRequestId} />
    </AppShell>
  );
}

import { GitHubPullRequestsPage } from '@/components/github/github-pull-requests-page';
import { AppShell } from '@/components/layout/app-shell';

export default function PullRequestsPage() {
  return (
    <AppShell>
      <GitHubPullRequestsPage />
    </AppShell>
  );
}

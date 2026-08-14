import { GitHubDashboard } from '@/components/github/github-dashboard';
import { AppShell } from '@/components/layout/app-shell';

export default function GitHubPage() {
  return (
    <AppShell>
      <GitHubDashboard />
    </AppShell>
  );
}

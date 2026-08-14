import { GitHubRepositoriesPage } from '@/components/github/github-repositories-page';
import { AppShell } from '@/components/layout/app-shell';

export default function RepositoriesPage() {
  return (
    <AppShell>
      <GitHubRepositoriesPage />
    </AppShell>
  );
}

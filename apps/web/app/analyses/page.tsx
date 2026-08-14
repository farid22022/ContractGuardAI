import { GitHubAnalysisList } from '@/components/github/github-analysis-list';
import { AppShell } from '@/components/layout/app-shell';

export default function AnalysesPage() {
  return (
    <AppShell>
      <GitHubAnalysisList />
    </AppShell>
  );
}

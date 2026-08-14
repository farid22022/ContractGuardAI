import { GitHubAnalysisList } from '@/components/github/github-analysis-list';
import { AppShell } from '@/components/layout/app-shell';

export default function AnalysisPage() {
  return (
    <AppShell>
      <GitHubAnalysisList />
    </AppShell>
  );
}

import { GitHubAnalysisDetail } from '@/components/github/github-analysis-detail';
import { AppShell } from '@/components/layout/app-shell';

type AnalysisPageProps = {
  params: Promise<{ analysisId: string }>;
};

export default async function AnalysisDetailPage({ params }: AnalysisPageProps) {
  const { analysisId } = await params;
  return (
    <AppShell>
      <GitHubAnalysisDetail analysisId={analysisId} />
    </AppShell>
  );
}

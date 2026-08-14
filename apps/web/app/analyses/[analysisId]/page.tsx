import { GitHubAnalysisDetail } from '@/components/github/github-analysis-detail';
import { AppShell } from '@/components/layout/app-shell';

type AnalysisAliasPageProps = {
  params: Promise<{ analysisId: string }>;
};

export default async function AnalysisAliasPage({ params }: AnalysisAliasPageProps) {
  const { analysisId } = await params;
  return (
    <AppShell>
      <GitHubAnalysisDetail analysisId={analysisId} />
    </AppShell>
  );
}

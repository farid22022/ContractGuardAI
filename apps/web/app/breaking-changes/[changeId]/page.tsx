import { BreakingChangeDetail } from '@/components/github/breaking-change-detail';
import { AppShell } from '@/components/layout/app-shell';

type BreakingChangePageProps = {
  params: Promise<{ changeId: string }>;
};

export default async function BreakingChangePage({ params }: BreakingChangePageProps) {
  const { changeId } = await params;
  return (
    <AppShell>
      <BreakingChangeDetail changeId={changeId} />
    </AppShell>
  );
}

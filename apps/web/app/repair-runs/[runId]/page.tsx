import { RepairRunDetail } from '@/components/validation/repair-run-detail';

type RepairRunPageProps = {
  params: Promise<{ runId: string }>;
};

export default async function RepairRunPage({ params }: RepairRunPageProps) {
  const { runId } = await params;
  return <RepairRunDetail runId={runId} />;
}

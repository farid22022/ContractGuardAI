import { AppShell } from '@/components/layout/app-shell';
import { RepairProposalList } from '@/components/repairs/repair-proposal-list';

export default function RepairsPage() {
  return (
    <AppShell>
      <RepairProposalList />
    </AppShell>
  );
}

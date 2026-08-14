import { AppShell } from '@/components/layout/app-shell';
import { ContractsOverview } from '@/components/contracts/contracts-overview';

export default function ContractsPage() {
  return (
    <AppShell>
      <ContractsOverview />
    </AppShell>
  );
}

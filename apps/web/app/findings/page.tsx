import { AppShell } from '@/components/layout/app-shell';
import { FindingsList } from '@/components/findings/findings-list';

export default function FindingsPage() {
  return (
    <AppShell>
      <FindingsList />
    </AppShell>
  );
}

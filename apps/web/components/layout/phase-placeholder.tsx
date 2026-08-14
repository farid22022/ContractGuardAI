import { AppShell } from './app-shell';
import { StatusBadge } from '@/components/ui/status-badge';

export function PhasePlaceholder({
  title,
  description
}: {
  title: string;
  description: string;
}) {
  return (
    <AppShell>
      <section className="rounded-[1.5rem] border border-line bg-paper p-6 shadow-panel">
        <StatusBadge tone="amber">Phase 2</StatusBadge>
        <h1 className="mt-4 text-2xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>
      </section>
    </AppShell>
  );
}

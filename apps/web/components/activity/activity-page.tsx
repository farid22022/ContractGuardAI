'use client';

import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useActivityLog } from '@/hooks/use-activity';
import { formatDate } from '@/lib/utils';

export function ActivityPage() {
  const { data: activity = [], isLoading } = useActivityLog();

  if (isLoading) {
    return <LoadingPanel label="Loading activity..." />;
  }

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Activity</h1>
        <p className="mt-1 text-sm text-zinc-600">System events, developer decisions, analysis progress, validation, and PR creation.</p>
      </div>
      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="divide-y divide-line">
          {activity.length > 0 ? (
            activity.map((item) => (
              <div key={item.id} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{item.title}</span>
                    <StatusBadge tone={tone(item.result)}>{item.result}</StatusBadge>
                  </div>
                  <p className="mt-1 text-zinc-600">{item.message}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {item.project?.name ?? item.resourceType} / {item.action}
                  </p>
                </div>
                <span className="text-zinc-500">{formatDate(item.createdAt)}</span>
              </div>
            ))
          ) : (
            <div className="px-4 py-8 text-sm text-zinc-600">No activity has been recorded yet.</div>
          )}
        </div>
      </section>
    </div>
  );
}

function tone(result: string) {
  if (result === 'SUCCESS') {
    return 'green' as const;
  }
  if (result === 'WARNING') {
    return 'amber' as const;
  }
  if (result === 'FAILED') {
    return 'red' as const;
  }
  return 'blue' as const;
}

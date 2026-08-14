import { cn } from '@/lib/utils';

export function LoadingPanel({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="rounded-[1.5rem] border border-line bg-paper p-6 shadow-panel">
      <div className="flex items-center gap-3 text-sm font-medium text-muted">
        <div className="grid h-8 w-8 place-items-center rounded-full bg-brand-orange-soft">
          <div className="h-3 w-3 animate-pulse rounded-full bg-accent" />
        </div>
        <span>{label}</span>
      </div>
      <div className="mt-5 grid gap-2">
        <SkeletonLine className="w-4/5" />
        <SkeletonLine className="w-2/3" />
      </div>
    </div>
  );
}

export function SkeletonLine({ className }: { className?: string }) {
  return <div className={cn('h-3 rounded-full bg-brand-orange-soft', className)} />;
}

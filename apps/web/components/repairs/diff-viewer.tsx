import { cn } from '@/lib/utils';

export function DiffViewer({ diff }: { diff: string }) {
  const lines = diff.split(/\r?\n/);

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-zinc-950 text-sm text-zinc-100">
      <pre className="overflow-x-auto p-0">
        <code className="block min-w-full">
          {lines.map((line, index) => {
            const kind = diffLineKind(line);
            return (
              <span
                key={`${index}-${line}`}
                className={cn(
                  'grid min-w-max grid-cols-[4rem_1fr] gap-4 px-4 py-0.5 leading-6',
                  kind === 'add' && 'bg-emerald-950 text-emerald-100',
                  kind === 'remove' && 'bg-red-950 text-red-100',
                  kind === 'hunk' && 'bg-blue-950 text-blue-100',
                  kind === 'file' && 'bg-zinc-900 text-zinc-300'
                )}
              >
                <span className="select-none text-right text-zinc-500">{index + 1}</span>
                <span className="whitespace-pre">{line || ' '}</span>
              </span>
            );
          })}
        </code>
      </pre>
    </div>
  );
}

function diffLineKind(line: string) {
  if (line.startsWith('+++') || line.startsWith('---')) {
    return 'file';
  }
  if (line.startsWith('@@')) {
    return 'hunk';
  }
  if (line.startsWith('+')) {
    return 'add';
  }
  if (line.startsWith('-')) {
    return 'remove';
  }
  return 'context';
}

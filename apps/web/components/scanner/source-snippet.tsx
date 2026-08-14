import { cn } from '@/lib/utils';

export function SourceSnippet({
  filePath,
  lineNumber,
  snippet,
  highlight
}: {
  filePath: string;
  lineNumber: number;
  snippet?: string | null;
  highlight?: string | null;
}) {
  const line = snippet || 'Source snippet was not captured for this usage.';
  const pieces = splitHighlight(line, highlight);

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-zinc-950 text-zinc-100">
      <div className="border-b border-zinc-800 px-4 py-2 text-xs text-zinc-400">
        {filePath}
      </div>
      <pre className="overflow-x-auto p-4 text-sm leading-6">
        <code className="grid grid-cols-[4rem_1fr] gap-4">
          <span className="select-none text-right text-zinc-500">{lineNumber}</span>
          <span>
            {pieces.map((piece, index) => (
              <span
                key={`${piece.text}-${index}`}
                className={cn(piece.highlighted && 'rounded bg-amber-300 px-1 text-zinc-950')}
              >
                {piece.text}
              </span>
            ))}
          </span>
        </code>
      </pre>
    </div>
  );
}

function splitHighlight(line: string, highlight?: string | null) {
  if (!highlight) {
    return [{ text: line, highlighted: false }];
  }
  const index = line.indexOf(highlight);
  if (index < 0) {
    return [{ text: line, highlighted: false }];
  }

  return [
    { text: line.slice(0, index), highlighted: false },
    { text: line.slice(index, index + highlight.length), highlighted: true },
    { text: line.slice(index + highlight.length), highlighted: false }
  ].filter((piece) => piece.text.length > 0);
}

export function ValuePreview({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="grid gap-1">
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <pre className="max-h-56 overflow-auto rounded-md border border-line bg-zinc-950 p-3 text-xs leading-5 text-zinc-100">
        {value === null || typeof value === 'undefined'
          ? 'null'
          : JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

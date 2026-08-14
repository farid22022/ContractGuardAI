'use client';

import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { StatusBadge } from '@/components/ui/status-badge';
import { formatDate } from '@/lib/utils';
import { ConsumerImpact } from '@/types';
import { ConfidenceBadge } from './confidence-badge';

export function ImpactList({ impacts }: { impacts?: ConsumerImpact[] }) {
  if (!impacts || impacts.length === 0) {
    return <div className="px-4 py-6 text-sm text-zinc-600">No potential consumer impacts detected.</div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[960px] border-collapse text-left text-sm">
        <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
          <tr>
            <th className="px-4 py-3 font-semibold">Impact</th>
            <th className="px-4 py-3 font-semibold">Consumer</th>
            <th className="px-4 py-3 font-semibold">Location</th>
            <th className="px-4 py-3 font-semibold">Confidence</th>
            <th className="px-4 py-3 font-semibold">Status</th>
            <th className="px-4 py-3 font-semibold">Created</th>
            <th className="px-4 py-3 text-right font-semibold">Open</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {impacts.map((impact) => (
            <tr key={impact.id} className="align-top">
              <td className="px-4 py-3">
                <p className="font-medium text-ink">{impact.propertyPath || impact.endpoint || impact.usageType}</p>
                <p className="mt-1 max-w-xl text-zinc-600">{impact.message}</p>
              </td>
              <td className="px-4 py-3">{impact.consumer?.name ?? 'Consumer'}</td>
              <td className="px-4 py-3">
                <code className="break-all rounded bg-zinc-100 px-1.5 py-1 text-xs text-zinc-700">
                  {impact.filePath}:{impact.lineNumber}
                </code>
              </td>
              <td className="px-4 py-3"><ConfidenceBadge confidence={impact.confidence} /></td>
              <td className="px-4 py-3">
                <StatusBadge tone={impact.status === 'OPEN' ? 'red' : impact.status === 'REVIEWED' ? 'green' : 'amber'}>
                  {impact.status}
                </StatusBadge>
              </td>
              <td className="px-4 py-3 text-zinc-600">{formatDate(impact.createdAt)}</td>
              <td className="px-4 py-3 text-right">
                <Link href={`/impacts/${impact.id}`} className="inline-flex items-center gap-1 text-accent hover:underline">
                  View
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

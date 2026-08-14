'use client';

import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { BreakingBadge, SeverityBadge } from '@/components/contracts/change-badges';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/field';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useFindings } from '@/hooks/use-findings';
import { formatDate } from '@/lib/utils';
import { ChangeSeverity, FindingStatus } from '@/types';

export function FindingsList() {
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const { data: findings, isLoading, isError } = useFindings({
    ...(status ? { status } : {}),
    ...(severity ? { severity } : {})
  });

  if (isLoading) {
    return <LoadingPanel label="Loading findings..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Findings could not be loaded.
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Findings</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Breaking OpenAPI compatibility changes that need manual review.
          </p>
        </div>
      </div>

      <section className="grid gap-3 rounded-lg border border-line bg-white p-4 shadow-panel md:grid-cols-2">
        <SelectField label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {(['OPEN', 'RESOLVED', 'IGNORED'] satisfies FindingStatus[]).map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectField>
        <SelectField label="Severity" value={severity} onChange={(event) => setSeverity(event.target.value)}>
          <option value="">All severities</option>
          {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'] satisfies ChangeSeverity[]).map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectField>
      </section>

      {findings && findings.length > 0 ? (
        <section className="overflow-hidden rounded-lg border border-line bg-white shadow-panel">
          <table className="w-full min-w-[980px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Severity</th>
                <th className="px-4 py-3 font-semibold">Title</th>
                <th className="px-4 py-3 font-semibold">Project</th>
                <th className="px-4 py-3 font-semibold">API</th>
                <th className="px-4 py-3 font-semibold">Endpoint</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Created</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {findings.map((finding) => {
                const change = finding.contractChange;
                return (
                  <tr key={finding.id} className="align-top">
                    <td className="px-4 py-3">
                      <SeverityBadge severity={finding.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{finding.title}</p>
                      <div className="mt-1">
                        <BreakingBadge breaking={change.breaking} />
                      </div>
                    </td>
                    <td className="px-4 py-3">{finding.project?.name ?? 'Project'}</td>
                    <td className="px-4 py-3">{change.contract?.provider?.name ?? 'API'}</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {change.method && change.path ? `${change.method} ${change.path}` : 'Schema'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={finding.status === 'OPEN' ? 'red' : finding.status === 'RESOLVED' ? 'green' : 'amber'}>
                        {finding.status}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-zinc-600">{formatDate(finding.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <Link href={`/findings/${finding.id}`}>
                          <Button icon={<ExternalLink className="h-4 w-4" aria-hidden />}>Open</Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : (
        <section className="rounded-lg border border-line bg-white p-8 text-center shadow-panel">
          <h2 className="text-lg font-semibold text-ink">No findings match the current filters.</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-600">
            Breaking changes create findings after a contract comparison runs.
          </p>
        </section>
      )}
    </div>
  );
}

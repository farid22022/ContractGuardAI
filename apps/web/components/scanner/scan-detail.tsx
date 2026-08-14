'use client';

import Link from 'next/link';
import { ArrowLeft, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import { useScan, useScanReport } from '@/hooks/use-scanner';
import { formatDate } from '@/lib/utils';
import { ApiUsage, ScanFile } from '@/types';
import { ConfidenceBadge } from './confidence-badge';
import { ImpactList } from './impact-list';

export function ScanDetail({ scanId }: { scanId: string }) {
  const { data: scan, isLoading, isError } = useScan(scanId);
  const report = useScanReport(scanId);

  if (isLoading) {
    return <LoadingPanel label="Loading scan..." />;
  }

  if (isError || !scan) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Scan could not be loaded.
      </div>
    );
  }

  function downloadReport() {
    if (!report.data) {
      return;
    }
    const blob = new Blob([JSON.stringify(report.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `contractguard-scan-${scanId}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={scan.consumer ? `/projects/${scan.consumer.projectId}/consumers/${scan.consumerId}` : '/consumers'} className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Consumer Scan
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-ink">Scan Report</h1>
          <p className="mt-1 text-sm text-zinc-600">{scan.consumer?.name ?? 'Consumer'} scanned {formatDate(scan.createdAt)}</p>
        </div>
        <Button
          icon={<Download className="h-4 w-4" aria-hidden />}
          disabled={!report.data}
          onClick={downloadReport}
        >
          Download JSON
        </Button>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Status" value={scan.status} />
        <Metric label="Files Scanned" value={scan.filesScanned} />
        <Metric label="API Usages" value={scan.usagesFound} />
        <Metric label="Potential Impacts" value={scan.impactsFound} />
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">API Usages</h2>
        </div>
        <UsageTable usages={scan.apiUsages ?? []} />
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Potential Impacts</h2>
        </div>
        <ImpactList impacts={scan.impacts ?? []} />
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Files</h2>
        </div>
        <FileTable files={scan.files ?? []} />
      </section>
    </div>
  );
}

function UsageTable({ usages }: { usages: ApiUsage[] }) {
  if (usages.length === 0) {
    return <div className="px-4 py-6 text-sm text-zinc-600">No API usages detected.</div>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[980px] border-collapse text-left text-sm">
        <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
          <tr>
            <th className="px-4 py-3 font-semibold">Usage</th>
            <th className="px-4 py-3 font-semibold">Endpoint</th>
            <th className="px-4 py-3 font-semibold">Property</th>
            <th className="px-4 py-3 font-semibold">Location</th>
            <th className="px-4 py-3 font-semibold">Confidence</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {usages.map((usage) => (
            <tr key={usage.id}>
              <td className="px-4 py-3">{usage.usageType}</td>
              <td className="px-4 py-3">{usage.httpMethod && usage.endpoint ? `${usage.httpMethod} ${usage.endpoint}` : 'Dynamic endpoint'}</td>
              <td className="px-4 py-3">{usage.propertyPath ?? 'Endpoint call'}</td>
              <td className="px-4 py-3">
                <code className="break-all rounded bg-zinc-100 px-1.5 py-1 text-xs text-zinc-700">
                  {usage.filePath}:{usage.lineNumber}
                </code>
              </td>
              <td className="px-4 py-3"><ConfidenceBadge confidence={usage.confidence} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FileTable({ files }: { files: ScanFile[] }) {
  if (files.length === 0) {
    return <div className="px-4 py-6 text-sm text-zinc-600">No source files were discovered.</div>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
        <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
          <tr>
            <th className="px-4 py-3 font-semibold">File</th>
            <th className="px-4 py-3 font-semibold">Language</th>
            <th className="px-4 py-3 font-semibold">Size</th>
            <th className="px-4 py-3 font-semibold">Status</th>
            <th className="px-4 py-3 font-semibold">Message</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {files.map((file) => (
            <tr key={file.id}>
              <td className="px-4 py-3"><code className="break-all text-xs">{file.filePath}</code></td>
              <td className="px-4 py-3">{file.language}</td>
              <td className="px-4 py-3">{file.size.toLocaleString()} bytes</td>
              <td className="px-4 py-3"><StatusBadge tone={file.status === 'SCANNED' ? 'green' : file.status === 'FAILED' ? 'red' : 'amber'}>{file.status}</StatusBadge></td>
              <td className="px-4 py-3 text-zinc-600">{file.errorMessage ?? 'OK'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <p className="text-sm font-medium text-zinc-600">{label}</p>
      <p className="mt-3 text-3xl font-semibold text-ink">{value}</p>
    </div>
  );
}

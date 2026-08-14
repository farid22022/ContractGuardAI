'use client';

import Link from 'next/link';
import { ChangeEvent, useRef, useState } from 'react';
import { ArrowLeft, FileArchive, FileScan, History, SearchCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  useConsumer,
  useConsumerImpacts,
  useConsumerScans,
  useScanArchive,
  useScanLocal
} from '@/hooks/use-scanner';
import { getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { Consumer, Scan } from '@/types';
import { ImpactList } from './impact-list';

export function ConsumerScanner({ projectId, consumerId }: { projectId: string; consumerId: string }) {
  const consumerQuery = useConsumer(consumerId);
  const scansQuery = useConsumerScans(consumerId);
  const impactsQuery = useConsumerImpacts(consumerId);
  const scanLocal = useScanLocal(consumerId, projectId);
  const scanArchive = useScanArchive(consumerId, projectId);
  const fileInput = useRef<HTMLInputElement>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  if (consumerQuery.isLoading) {
    return <LoadingPanel label="Loading consumer..." />;
  }

  if (consumerQuery.isError || !consumerQuery.data) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Consumer could not be loaded.
      </div>
    );
  }

  const consumer = consumerQuery.data as Consumer;
  const scans = scansQuery.data ?? [];
  const impacts = impactsQuery.data ?? [];
  const latestScan = scans[0] ?? consumer.lastScan ?? null;
  const isScanning = scanLocal.isPending || scanArchive.isPending;

  async function runLocalScan() {
    setApiError(null);
    try {
      await scanLocal.mutateAsync();
    } catch (error) {
      setApiError(getErrorMessage(error, 'Consumer scan could not be started.'));
    }
  }

  async function uploadArchive(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setApiError(null);
    try {
      await scanArchive.mutateAsync(file);
    } catch (error) {
      setApiError(getErrorMessage(error, 'Source archive could not be scanned.'));
    } finally {
      event.target.value = '';
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/projects/${projectId}/consumers`} className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-accent">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Consumers
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-ink">{consumer.name}</h1>
          <p className="mt-1 text-sm text-zinc-600">{consumer.description || 'No description provided.'}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge tone="blue">{consumer.language}</StatusBadge>
            <StatusBadge>{consumer.framework || 'Generic JS/TS'}</StatusBadge>
            <StatusBadge>{consumer.packageManager}</StatusBadge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            disabled={isScanning}
            onClick={runLocalScan}
            icon={<SearchCode className="h-4 w-4" aria-hidden />}
          >
            {scanLocal.isPending ? 'Scanning...' : 'Scan Local Project'}
          </Button>
          <Button
            disabled={isScanning}
            onClick={() => fileInput.current?.click()}
            icon={<FileArchive className="h-4 w-4" aria-hidden />}
          >
            Scan ZIP
          </Button>
          <input ref={fileInput} hidden type="file" accept=".zip,application/zip" onChange={uploadArchive} />
        </div>
      </div>

      {apiError ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-danger">
          {apiError}
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Last Scan" value={latestScan ? latestScan.status : 'None'} />
        <Metric label="Files Scanned" value={latestScan?.filesScanned ?? 0} />
        <Metric label="API Usages" value={latestScan?.usagesFound ?? consumer.apiUsageCount ?? 0} />
        <Metric label="Potential Impacts" value={latestScan?.impactsFound ?? consumer.impactCount ?? 0} />
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <History className="h-4 w-4 text-zinc-500" aria-hidden />
          <h2 className="text-sm font-semibold text-ink">Scan History</h2>
        </div>
        <ScanHistory scans={scans} loading={scansQuery.isLoading} />
      </section>

      <section className="rounded-lg border border-line bg-white shadow-panel">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <FileScan className="h-4 w-4 text-zinc-500" aria-hidden />
          <h2 className="text-sm font-semibold text-ink">Potential Contract Impacts</h2>
        </div>
        <ImpactList impacts={impacts} />
      </section>
    </div>
  );
}

function ScanHistory({ scans, loading }: { scans: Scan[]; loading: boolean }) {
  if (loading) {
    return <LoadingPanel label="Loading scan history..." />;
  }
  if (scans.length === 0) {
    return <div className="px-4 py-6 text-sm text-zinc-600">No scans have been run for this consumer.</div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left text-sm">
        <thead className="border-b border-line bg-zinc-50 text-xs uppercase text-zinc-500">
          <tr>
            <th className="px-4 py-3 font-semibold">Scan</th>
            <th className="px-4 py-3 font-semibold">Source</th>
            <th className="px-4 py-3 font-semibold">Files</th>
            <th className="px-4 py-3 font-semibold">Usages</th>
            <th className="px-4 py-3 font-semibold">Impacts</th>
            <th className="px-4 py-3 font-semibold">Created</th>
            <th className="px-4 py-3 text-right font-semibold">Open</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {scans.map((scan) => (
            <tr key={scan.id}>
              <td className="px-4 py-3"><StatusBadge tone={scan.status === 'COMPLETED' ? 'green' : scan.status === 'FAILED' ? 'red' : 'amber'}>{scan.status}</StatusBadge></td>
              <td className="px-4 py-3">{scan.sourceType}</td>
              <td className="px-4 py-3">{scan.filesScanned} scanned / {scan.filesSkipped} skipped</td>
              <td className="px-4 py-3">{scan.usagesFound}</td>
              <td className="px-4 py-3">{scan.impactsFound}</td>
              <td className="px-4 py-3 text-zinc-600">{formatDate(scan.createdAt)}</td>
              <td className="px-4 py-3 text-right">
                <Link href={`/scans/${scan.id}`} className="text-accent hover:underline">View Scan</Link>
              </td>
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

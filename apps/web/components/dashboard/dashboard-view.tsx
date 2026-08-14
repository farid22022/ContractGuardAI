'use client';

import Link from 'next/link';
import {
  AlertTriangle,
  Bot,
  Boxes,
  CheckCircle2,
  GitCompareArrows,
  GitPullRequest,
  Plus,
  Server,
  Users,
  Wrench
} from 'lucide-react';
import { useCurrentUser } from '@/hooks/use-auth';
import { useAiStatus, useAiSummary } from '@/hooks/use-ai';
import {
  useDashboardSummary,
  useRecentAnalyses,
  useRecentBreakingChanges,
  useRecentRepairs
} from '@/hooks/use-dashboard';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/ui/loading';
import { StatusBadge } from '@/components/ui/status-badge';

export function DashboardView() {
  const { data: user } = useCurrentUser();
  const { data: summary, isLoading, isError } = useDashboardSummary();
  const { data: analyses = [] } = useRecentAnalyses();
  const { data: breakingChanges = [] } = useRecentBreakingChanges();
  const { data: repairs = [] } = useRecentRepairs();
  const { data: aiStatus } = useAiStatus();
  const { data: aiSummary } = useAiSummary();

  if (isLoading) {
    return <LoadingPanel label="Loading dashboard..." />;
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger">
        Dashboard data could not be loaded.
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="rounded-[1.75rem] border border-line bg-paper p-5 shadow-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">ContractGuard workspace</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink">Welcome back, {user?.name}.</h1>
          <p className="mt-1 text-sm text-muted">
            Follow the full contract workflow from analysis to repair, validation, approval, and draft PR.
          </p>
        </div>
        <Link href="/projects/new">
          <Button variant="primary" icon={<Plus className="h-4 w-4" aria-hidden />}>
            New Project
          </Button>
        </Link>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-7">
        <Metric label="Projects" value={summary?.projects ?? 0} icon={<Boxes className="h-4 w-4" />} />
        <Metric label="API Providers" value={summary?.apiProviders ?? 0} icon={<Server className="h-4 w-4" />} />
        <Metric label="Consumers" value={summary?.consumers ?? 0} icon={<Users className="h-4 w-4" />} />
        <Metric label="Breaking Changes" value={summary?.breakingChanges ?? 0} icon={<AlertTriangle className="h-4 w-4" />} />
        <Metric label="Pending Reviews" value={summary?.pendingRepairs ?? 0} icon={<Wrench className="h-4 w-4" />} />
        <Metric label="Validated Repairs" value={summary?.validatedRepairs ?? 0} icon={<CheckCircle2 className="h-4 w-4" />} />
        <Metric label="Draft PRs" value={summary?.draftPullRequests ?? 0} icon={<GitPullRequest className="h-4 w-4" />} />
      </section>

      <section className="grid gap-3 md:grid-cols-4">
        <HealthMetric label="Healthy" value={summary?.healthyProjects ?? 0} tone="green" />
        <HealthMetric label="Warning" value={summary?.warningProjects ?? 0} tone="amber" />
        <HealthMetric label="Critical" value={summary?.criticalProjects ?? 0} tone="red" />
        <HealthMetric label="Unknown" value={summary?.unknownProjects ?? 0} tone="neutral" />
      </section>

      <section className="grid gap-3 lg:grid-cols-[1.2fr_2fr]">
        <div className="rounded-[1.5rem] border border-line bg-paper p-4 shadow-panel">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">AI Status</h2>
            <Bot className="h-4 w-4 text-muted" aria-hidden />
          </div>
          <p className="mt-3 text-sm font-medium text-ink">
            {aiStatus?.available ? 'Available' : 'AI unavailable'}
          </p>
          <p className="mt-1 text-sm text-muted">
            {aiStatus?.available
              ? `Model: ${aiStatus.model}`
              : aiStatus?.reason ?? 'Start Ollama to enable repair analysis.'}
          </p>
          <p className="mt-3 text-xs text-muted">AI processing is running locally.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Metric label="AI Runs" value={aiSummary?.totalRuns ?? 0} icon={<Bot className="h-4 w-4" />} />
          <Metric label="Successful Runs" value={aiSummary?.successfulRuns ?? 0} icon={<Bot className="h-4 w-4" />} />
          <Metric label="Failed Runs" value={aiSummary?.failedRuns ?? 0} icon={<AlertTriangle className="h-4 w-4" />} />
          <Metric label="Repair Proposals" value={aiSummary?.repairProposals ?? 0} icon={<Wrench className="h-4 w-4" />} />
          <Metric label="Approved" value={aiSummary?.approvedProposals ?? 0} icon={<Wrench className="h-4 w-4" />} />
        </div>
      </section>

      <section className="grid gap-5 xl:grid-cols-3">
        <Panel title="Recent Analyses">
          {analyses.length > 0 ? (
            analyses.map((analysis) => (
              <Link key={analysis.id} href={`/analyses/${analysis.id}`} className="grid gap-1 py-3 text-sm hover:text-accent">
                <span className="font-medium text-ink">{analysis.providerRepository?.fullName ?? analysis.id}</span>
                <span className="text-muted">{analysis.status} / {analysis.repairProposals?.length ?? 0} repairs / {formatDate(analysis.createdAt)}</span>
              </Link>
            ))
          ) : (
            <EmptyLine href="/github/repositories" label="No analyses yet. Start with a GitHub repository." />
          )}
        </Panel>
        <Panel title="Breaking Changes">
          {breakingChanges.length > 0 ? (
            breakingChanges.map((change) => (
              <Link key={change.id} href={`/breaking-changes/${change.id}`} className="grid gap-1 py-3 text-sm hover:text-accent">
                <span className="font-medium text-ink">{change.summary}</span>
                <span className="text-muted">{change.method} {change.path} / {change.severity}</span>
              </Link>
            ))
          ) : (
            <EmptyLine href="/contracts" label="No breaking changes found." />
          )}
        </Panel>
        <Panel title="Repair Workflow">
          {repairs.length > 0 ? (
            repairs.map((repair) => (
              <Link key={repair.id} href={`/repair-proposals/${repair.id}`} className="grid gap-1 py-3 text-sm hover:text-accent">
                <span className="font-medium text-ink">{repair.title}</span>
                <span className="text-muted">{repair.status} / {repair.repairRuns?.[0]?.repairVerification?.status ?? 'NOT_VALIDATED'}</span>
              </Link>
            ))
          ) : (
            <EmptyLine href="/github/analysis" label="No repair proposals yet." />
          )}
        </Panel>
      </section>

      <section className="rounded-[1.5rem] border border-line bg-paper p-4 shadow-panel">
        <div className="flex items-center gap-2">
          <GitCompareArrows className="h-4 w-4 text-muted" aria-hidden />
          <h2 className="text-sm font-semibold text-ink">Workflow</h2>
        </div>
        <div className="mt-4 grid gap-2 text-sm md:grid-cols-7">
          {['Connect GitHub', 'Run Analysis', 'Review Impact', 'Inspect Repair', 'Validate', 'Approve', 'Draft PR'].map((step, index) => (
            <div key={step} className="rounded-2xl border border-line bg-surface px-3 py-2">
              <span className="text-xs font-semibold text-muted">{index + 1}</span>
              <p className="mt-1 font-medium text-ink">{step}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="rounded-[1.5rem] border border-line bg-paper p-4 shadow-panel transition hover:-translate-y-0.5 hover:border-accent hover:shadow-soft">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className="text-muted">{icon}</span>
      </div>
      <p className="mt-3 text-3xl font-semibold text-ink">{value}</p>
    </div>
  );
}

function HealthMetric({ label, value, tone }: { label: string; value: number; tone: 'green' | 'amber' | 'red' | 'neutral' }) {
  return (
    <div className="rounded-[1.5rem] border border-line bg-paper p-4 shadow-panel">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted">{label} Projects</p>
        <StatusBadge tone={tone}>{value}</StatusBadge>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[1.5rem] border border-line bg-paper shadow-panel">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
      </div>
      <div className="divide-y divide-line px-4">{children}</div>
    </section>
  );
}

function EmptyLine({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="block py-6 text-sm text-muted hover:text-accent">
      {label}
    </Link>
  );
}

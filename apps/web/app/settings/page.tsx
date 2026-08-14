'use client';

import Link from 'next/link';
import { Bot, Github, ShieldCheck, TestTube2, User, Bell } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { useCurrentUser } from '@/hooks/use-auth';
import { useAiStatus } from '@/hooks/use-ai';
import { useNotifications } from '@/hooks/use-activity';
import { useGitHubConnection, useGitHubStatus } from '@/hooks/use-github';
import { useDockerStatus } from '@/hooks/use-validation';

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsContent />
    </AppShell>
  );
}

function SettingsContent() {
  const { data: user } = useCurrentUser();
  const { data: ai } = useAiStatus();
  const { data: docker } = useDockerStatus();
  const { data: githubStatus } = useGitHubStatus();
  const { data: connection } = useGitHubConnection();
  const { data: notifications = [] } = useNotifications();

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Settings</h1>
        <p className="mt-1 text-sm text-zinc-600">Workspace configuration and local service status.</p>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <Panel icon={<User className="h-4 w-4" />} title="Profile">
          <Info label="Name" value={user?.name ?? 'Developer'} />
          <Info label="Email" value={user?.email ?? 'Signed in'} />
        </Panel>

        <Panel icon={<Github className="h-4 w-4" />} title="GitHub">
          <Info label="Connection" value={connection ? `@${connection.githubUsername}` : 'Not connected'} />
          <StatusBadge tone={connection ? 'green' : githubStatus?.mocked ? 'amber' : 'red'}>
            {connection ? connection.status : githubStatus?.mocked ? 'MOCK READY' : 'NOT CONNECTED'}
          </StatusBadge>
          <Link href="/settings/integrations/github" className="mt-3 inline-flex">
            <Button>GitHub Settings</Button>
          </Link>
        </Panel>

        <Panel icon={<Bot className="h-4 w-4" />} title="AI">
          <Info label="Provider" value="Ollama" />
          <Info label="Model" value={ai?.model ?? 'Not configured'} />
          <StatusBadge tone={ai?.available ? 'green' : 'amber'}>{ai?.available ? 'CONNECTED' : 'UNAVAILABLE'}</StatusBadge>
          {!ai?.available && <p className="mt-2 text-sm text-zinc-600">{ai?.reason ?? 'Start Ollama to enable repair analysis.'}</p>}
        </Panel>

        <Panel icon={<TestTube2 className="h-4 w-4" />} title="Validation">
          <Info label="Package Manager" value="pnpm" />
          <Info label="Build" value="pnpm build" />
          <Info label="Tests" value="pnpm test" />
          <StatusBadge tone={docker?.available ? 'green' : docker?.mocked ? 'amber' : 'red'}>
            {docker?.available ? 'DOCKER READY' : docker?.mocked ? 'MOCK DOCKER' : 'DOCKER UNAVAILABLE'}
          </StatusBadge>
        </Panel>

        <Panel icon={<Bell className="h-4 w-4" />} title="Notifications">
          <Info label="Unread" value={`${notifications.filter((item) => !item.read).length}`} />
          <Info label="Recent" value={`${notifications.length}`} />
        </Panel>

        <Panel icon={<ShieldCheck className="h-4 w-4" />} title="Security">
          <Info label="Session" value="HTTP-only cookie" />
          <Info label="PR Merge" value="Manual only" />
          <Info label="Patch Application" value="Isolated validation workspace" />
        </Panel>
      </section>
    </div>
  );
}

function Panel({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
      <div className="mb-4 flex items-center gap-2">
        <span className="text-zinc-500">{icon}</span>
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
      </div>
      <div className="grid gap-3 text-sm">{children}</div>
    </section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase text-zinc-500">{label}</p>
      <p className="mt-1 font-medium text-ink">{value}</p>
    </div>
  );
}

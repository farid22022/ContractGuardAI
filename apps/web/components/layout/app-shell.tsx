'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Boxes,
  Braces,
  Bug,
  GitCompareArrows,
  GitPullRequest,
  LayoutDashboard,
  LogOut,
  Server,
  Settings,
  ShieldCheck,
  TestTube2,
  Wrench
} from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useCurrentUser, useLogout } from '@/hooks/use-auth';
import { cn } from '@/lib/utils';
import { LoadingPanel } from '@/components/ui/loading';
import { Button } from '@/components/ui/button';
import { GlobalSearch } from './global-search';
import { NotificationDropdown } from './notification-dropdown';

const navItems = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/projects', label: 'Projects', icon: Boxes },
  { href: '/contracts', label: 'API Contracts', icon: Braces },
  { href: '/consumers', label: 'Consumers', icon: Activity },
  { href: '/findings', label: 'Findings', icon: Bug },
  { href: '/repairs', label: 'Repairs', icon: Wrench },
  { href: '/validation', label: 'Validation', icon: TestTube2 },
  { href: '/github/analysis', label: 'Analyses', icon: GitCompareArrows },
  { href: '/github', label: 'GitHub', icon: GitPullRequest },
  { href: '/pull-requests', label: 'Pull Requests', icon: GitPullRequest },
  { href: '/activity', label: 'Activity', icon: Activity },
  { href: '/system', label: 'System', icon: Server }
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: user, isLoading, isError } = useCurrentUser();
  const logout = useLogout();

  useEffect(() => {
    if (isError) {
      router.replace('/login');
    }
  }, [isError, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-surface p-6">
        <LoadingPanel label="Loading secure workspace..." />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-surface">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/92 backdrop-blur-xl">
        <div className="flex min-h-16 items-center gap-4 px-4 md:px-6">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2 font-semibold text-ink">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-accent text-white shadow-orange">
              <ShieldCheck className="h-4 w-4" aria-hidden />
            </span>
            <span className="hidden sm:inline">ContractGuard AI</span>
          </Link>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-3">
            <NotificationDropdown />
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-ink">{user.name}</p>
              <p className="text-xs text-muted">{user.email}</p>
            </div>
            <Button
              variant="ghost"
              title="Log out"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              icon={<LogOut className="h-4 w-4" aria-hidden />}
            >
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </div>
      </header>
      <div className="grid md:grid-cols-[260px_1fr]">
        <aside className="border-b border-line bg-night text-white md:min-h-[calc(100vh-64px)] md:border-b-0 md:border-r md:border-white/10">
          <div className="hidden px-5 pt-5 text-xs font-semibold uppercase tracking-[0.14em] text-white/40 md:block">
            Workspace
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 py-3 md:grid md:overflow-visible md:px-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || (item.href !== '/github' && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex min-h-10 shrink-0 items-center gap-2 rounded-2xl px-3 text-sm font-medium text-white/62 transition hover:bg-white/8 hover:text-white',
                    active && 'bg-accent text-white shadow-orange hover:bg-accent hover:text-white'
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/settings"
              className={cn(
                'mt-0 flex min-h-10 shrink-0 items-center gap-2 rounded-2xl px-3 text-sm font-medium text-white/62 transition hover:bg-white/8 hover:text-white md:mt-6',
                pathname === '/settings' && 'bg-accent text-white shadow-orange hover:bg-accent hover:text-white'
              )}
            >
              <Settings className="h-4 w-4" aria-hidden />
              Settings
            </Link>
          </nav>
        </aside>
        <main className="min-w-0 px-4 py-5 md:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

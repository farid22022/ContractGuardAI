'use client';

import Link from 'next/link';
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useRepairProposals } from '@/hooks/use-ai';
import { useGitHubAnalyses, useGitHubPullRequests, useGitHubRepositories } from '@/hooks/use-github';
import { useProjects } from '@/hooks/use-projects';

export function GlobalSearch() {
  const [query, setQuery] = useState('');
  const { data: projects = [] } = useProjects();
  const { data: repositories = [] } = useGitHubRepositories();
  const { data: analyses = [] } = useGitHubAnalyses();
  const { data: repairs = [] } = useRepairProposals();
  const { data: prs = [] } = useGitHubPullRequests();

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (normalized.length < 2) {
      return [];
    }
    return [
      ...projects.map((item) => ({ label: item.name, detail: 'Project', href: `/projects/${item.id}` })),
      ...repositories.map((item) => ({ label: item.fullName, detail: 'Repository', href: `/github/repositories/${item.id}` })),
      ...analyses.map((item) => ({
        label: item.providerRepository?.fullName ?? item.id,
        detail: `Analysis ${item.status}`,
        href: `/analyses/${item.id}`
      })),
      ...repairs.map((item) => ({ label: item.title, detail: `Repair ${item.status}`, href: `/repair-proposals/${item.id}` })),
      ...prs.map((item) => ({ label: `#${item.githubPrNumber} ${item.title}`, detail: `PR ${item.state}`, href: `/pull-requests/${item.id}` }))
    ]
      .filter((item) => `${item.label} ${item.detail}`.toLowerCase().includes(normalized))
      .slice(0, 8);
  }, [analyses, prs, projects, query, repairs, repositories]);

  return (
    <div className="relative hidden w-full max-w-lg md:block">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        className="h-10 w-full rounded-full border border-line bg-paper pl-10 pr-4 text-sm text-ink outline-none transition focus:border-accent focus:bg-white focus:ring-2 focus:ring-orange-100"
        placeholder="Search ContractGuard"
        aria-label="Search ContractGuard"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {results.length > 0 && (
        <div className="absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-[1.25rem] border border-line bg-paper shadow-premium">
          {results.map((item) => (
            <Link
              key={`${item.detail}-${item.href}`}
              href={item.href}
              className="block border-b border-line px-4 py-3 text-sm last:border-b-0 hover:bg-brand-orange-soft"
              onClick={() => setQuery('')}
            >
              <span className="font-medium text-ink">{item.label}</span>
              <span className="ml-2 text-xs text-muted">{item.detail}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { ContractChange, DashboardSummary, GitHubAnalysis, RepairProposal } from '@/types';

export function useDashboardSummary() {
  return useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: async () => {
      const response = await api.get<DashboardSummary>('/dashboard/summary');
      return response.data;
    },
    refetchInterval: 10000
  });
}

export function useRecentAnalyses() {
  return useQuery({
    queryKey: ['dashboard', 'recent-analyses'],
    queryFn: async () => {
      const response = await api.get<GitHubAnalysis[]>('/dashboard/recent-analyses');
      return response.data;
    },
    refetchInterval: 10000
  });
}

export function useRecentBreakingChanges() {
  return useQuery({
    queryKey: ['dashboard', 'recent-breaking-changes'],
    queryFn: async () => {
      const response = await api.get<ContractChange[]>('/dashboard/recent-breaking-changes');
      return response.data;
    }
  });
}

export function useRecentRepairs() {
  return useQuery({
    queryKey: ['dashboard', 'recent-repairs'],
    queryFn: async () => {
      const response = await api.get<RepairProposal[]>('/dashboard/recent-repairs');
      return response.data;
    },
    refetchInterval: 10000
  });
}

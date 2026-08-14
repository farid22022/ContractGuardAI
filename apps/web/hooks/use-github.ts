'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import {
  GitHubConnection,
  GitHubAnalysis,
  GitHubBranch,
  GitHubPullRequest,
  GitHubRepository,
  GitHubRepositoryFile,
  GitHubStatus,
  ProjectGitHubSummary,
  RepositoryConfiguration,
  RepositoryRole,
  ContractChange
} from '@/types';

export function useGitHubStatus() {
  return useQuery({
    queryKey: ['github', 'status'],
    queryFn: async () => {
      const response = await api.get<GitHubStatus>('/github/status');
      return response.data;
    }
  });
}

export function useGitHubConnection() {
  return useQuery({
    queryKey: ['github', 'connection'],
    queryFn: async () => {
      const response = await api.get<GitHubConnection | null>('/github/connection');
      return response.data;
    }
  });
}

export function useGitHubRepositories() {
  return useQuery({
    queryKey: ['github', 'repositories'],
    queryFn: async () => {
      const response = await api.get<GitHubRepository[]>('/github/repositories');
      return response.data;
    }
  });
}

export function useGitHubRepository(repositoryId: string) {
  return useQuery({
    queryKey: ['github', 'repositories', repositoryId],
    queryFn: async () => {
      const response = await api.get<GitHubRepository>(`/github/repositories/${repositoryId}`);
      return response.data;
    },
    enabled: Boolean(repositoryId)
  });
}

export function useGitHubRepositoryBranches(repositoryId: string) {
  return useQuery({
    queryKey: ['github', 'repositories', repositoryId, 'branches'],
    queryFn: async () => {
      const response = await api.get<GitHubBranch[]>(`/github/repositories/${repositoryId}/branches`);
      return response.data;
    },
    enabled: Boolean(repositoryId)
  });
}

export function useGitHubRepositoryFiles(repositoryId: string, branch?: string) {
  return useQuery({
    queryKey: ['github', 'repositories', repositoryId, 'files', branch],
    queryFn: async () => {
      const response = await api.get<GitHubRepositoryFile[]>(`/github/repositories/${repositoryId}/files`, {
        params: { branch }
      });
      return response.data;
    },
    enabled: Boolean(repositoryId)
  });
}

export function useGitHubAnalyses() {
  return useQuery({
    queryKey: ['github', 'analysis'],
    queryFn: async () => {
      const response = await api.get<GitHubAnalysis[]>('/github/analysis');
      return response.data;
    },
    refetchInterval: 5000
  });
}

export function useProjectGitHubAnalyses(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'analyses'],
    queryFn: async () => {
      const response = await api.get<GitHubAnalysis[]>(`/projects/${projectId}/analyses`);
      return response.data;
    },
    enabled: Boolean(projectId),
    refetchInterval: 5000
  });
}

export function useGitHubAnalysis(analysisId: string) {
  return useQuery({
    queryKey: ['github', 'analysis', analysisId],
    queryFn: async () => {
      const response = await api.get<GitHubAnalysis>(`/github/analysis/${analysisId}`);
      return response.data;
    },
    enabled: Boolean(analysisId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && ['COMPLETED', 'FAILED'].includes(status) ? false : 2500;
    }
  });
}

export function useBreakingChange(changeId: string) {
  return useQuery({
    queryKey: ['breaking-changes', changeId],
    queryFn: async () => {
      const response = await api.get<ContractChange>(`/breaking-changes/${changeId}`);
      return response.data;
    },
    enabled: Boolean(changeId)
  });
}

export function useGitHubPullRequests() {
  return useQuery({
    queryKey: ['github', 'pull-requests'],
    queryFn: async () => {
      const response = await api.get<GitHubPullRequest[]>('/github/pull-requests');
      return response.data;
    },
    refetchInterval: 15000
  });
}

export function useProjectGitHubSummary(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'github'],
    queryFn: async () => {
      const response = await api.get<ProjectGitHubSummary>(`/projects/${projectId}/github`);
      return response.data;
    },
    enabled: Boolean(projectId)
  });
}

export function useConnectMockGitHub() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await api.post<GitHubConnection>('/github/mock/connect', {});
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['github'] });
    }
  });
}

export function useStartGitHubConnection() {
  return useMutation({
    mutationFn: async () => {
      const response = await api.get<{ url: string }>('/github/connect-url');
      return response.data;
    },
    onSuccess: ({ url }) => {
      window.location.assign(url);
    }
  });
}

export function useSyncGitHubRepositories() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await api.post<GitHubRepository[]>('/github/sync');
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['github'] });
    }
  });
}

export function useDisconnectGitHub() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await api.delete<{ success: true }>('/github/connection');
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['github'] });
    }
  });
}

export function useConnectGitHubRepository(repositoryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      projectId: string;
      role: RepositoryRole;
      baseBranch?: string;
      packageManager?: string;
      contractPath?: string;
      sourceDirectory?: string;
    }) => {
      const response = await api.post<RepositoryConfiguration>(`/github/repositories/${repositoryId}/connect`, input);
      return response.data;
    },
    onSuccess: (config) => {
      void queryClient.invalidateQueries({ queryKey: ['github'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', config.projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', config.projectId, 'github'] });
    }
  });
}

export function useStartGitHubAnalysis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      projectId: string;
      providerRepositoryId: string;
      providerBranch?: string;
      consumerRepositoryIds: string[];
      consumerBranches?: Record<string, string>;
    }) => {
      const response = await api.post<GitHubAnalysis>('/github/analyze', input);
      return response.data;
    },
    onSuccess: (analysis) => {
      void queryClient.invalidateQueries({ queryKey: ['github'] });
      void queryClient.invalidateQueries({ queryKey: ['github', 'analysis', analysis.id] });
    }
  });
}

export function useCreateGitHubPullRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { repairRunId?: string; analysisId?: string; repairProposalId?: string }) => {
      const response = await api.post<GitHubPullRequest>('/github/pull-requests', input);
      return response.data;
    },
    onSuccess: (pr) => {
      void queryClient.invalidateQueries({ queryKey: ['github'] });
      void queryClient.invalidateQueries({ queryKey: ['github', 'pull-requests', pr.id] });
    }
  });
}

export function useCreateDraftPullRequest(repairRunId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await api.post<GitHubPullRequest>(`/repair-runs/${repairRunId}/github/draft-pr`);
      return response.data;
    },
    onSuccess: (pr) => {
      void queryClient.invalidateQueries({ queryKey: ['github'] });
      void queryClient.invalidateQueries({ queryKey: ['repair-runs', repairRunId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', pr.repairRun?.projectId, 'github'] });
    }
  });
}

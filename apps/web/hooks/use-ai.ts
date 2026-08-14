'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import {
  AiRun,
  AiStatus,
  AiSummary,
  AnalyzeImpactResponse,
  RepairProposal,
  TestProposal
} from '@/types';

export function useAiStatus() {
  return useQuery({
    queryKey: ['ai', 'status'],
    queryFn: async () => {
      const response = await api.get<AiStatus>('/ai/status');
      return response.data;
    },
    refetchInterval: 30000
  });
}

export function useAiSummary() {
  return useQuery({
    queryKey: ['ai', 'summary'],
    queryFn: async () => {
      const response = await api.get<AiSummary>('/ai/summary');
      return response.data;
    }
  });
}

export function useAnalyzeImpact(impactId: string) {
  const queryClient = useQueryClient();
  return useMutation<AnalyzeImpactResponse, Error, boolean | undefined>({
    mutationFn: async (runAgain = false) => {
      const response = await api.post<AnalyzeImpactResponse>(`/impacts/${impactId}/ai-analyze`, {
        runAgain
      });
      return response.data;
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['impacts', impactId, 'ai-runs'] });
      void queryClient.invalidateQueries({ queryKey: ['ai-runs', result.aiRunId] });
      void queryClient.invalidateQueries({ queryKey: ['repair-proposals'] });
      void queryClient.invalidateQueries({ queryKey: ['ai', 'summary'] });
    }
  });
}

export function useImpactAiRuns(impactId: string) {
  return useQuery({
    queryKey: ['impacts', impactId, 'ai-runs'],
    queryFn: async () => {
      const response = await api.get<AiRun[]>(`/impacts/${impactId}/ai-runs`);
      return response.data;
    },
    enabled: Boolean(impactId),
    refetchInterval: (query) => {
      const active = query.state.data?.some((run) => run.status === 'PENDING' || run.status === 'RUNNING');
      return active ? 2500 : false;
    }
  });
}

export function useAiRun(aiRunId: string) {
  return useQuery({
    queryKey: ['ai-runs', aiRunId],
    queryFn: async () => {
      const response = await api.get<AiRun>(`/ai-runs/${aiRunId}`);
      return response.data;
    },
    enabled: Boolean(aiRunId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'PENDING' || status === 'RUNNING' ? 2500 : false;
    }
  });
}

export function useRepairProposals() {
  return useQuery({
    queryKey: ['repair-proposals'],
    queryFn: async () => {
      const response = await api.get<RepairProposal[]>('/repair-proposals');
      return response.data;
    }
  });
}

export function useRepairProposal(proposalId: string) {
  return useQuery({
    queryKey: ['repair-proposals', proposalId],
    queryFn: async () => {
      const response = await api.get<RepairProposal>(`/repair-proposals/${proposalId}`);
      return response.data;
    },
    enabled: Boolean(proposalId)
  });
}

export function useRepairProposalTests(proposalId: string) {
  return useQuery({
    queryKey: ['repair-proposals', proposalId, 'tests'],
    queryFn: async () => {
      const response = await api.get<TestProposal[]>(`/repair-proposals/${proposalId}/tests`);
      return response.data;
    },
    enabled: Boolean(proposalId)
  });
}

export function useApproveRepairProposal(proposalId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await api.post<RepairProposal>(`/repair-proposals/${proposalId}/approve`);
      return response.data;
    },
    onSuccess: (proposal) => {
      invalidateProposal(queryClient, proposal);
    }
  });
}

export function useRejectRepairProposal(proposalId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (reason?: string) => {
      const response = await api.post<RepairProposal>(`/repair-proposals/${proposalId}/reject`, {
        reason
      });
      return response.data;
    },
    onSuccess: (proposal) => {
      invalidateProposal(queryClient, proposal);
    }
  });
}

function invalidateProposal(queryClient: ReturnType<typeof useQueryClient>, proposal: RepairProposal) {
  void queryClient.invalidateQueries({ queryKey: ['repair-proposals'] });
  void queryClient.invalidateQueries({ queryKey: ['repair-proposals', proposal.id] });
  void queryClient.invalidateQueries({ queryKey: ['repair-proposals', proposal.id, 'tests'] });
  void queryClient.invalidateQueries({ queryKey: ['ai-runs', proposal.aiRunId] });
  void queryClient.invalidateQueries({ queryKey: ['impacts', proposal.impactId, 'ai-runs'] });
  void queryClient.invalidateQueries({ queryKey: ['ai', 'summary'] });
}

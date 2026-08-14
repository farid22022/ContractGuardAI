'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import {
  DockerStatus,
  RepairRun,
  RepairRunReport
} from '@/types';

export function useDockerStatus() {
  return useQuery({
    queryKey: ['validation', 'docker-status'],
    queryFn: async () => {
      const response = await api.get<DockerStatus>('/validation/docker/status');
      return response.data;
    },
    refetchInterval: 30000
  });
}

export function useRepairRuns() {
  return useQuery({
    queryKey: ['repair-runs'],
    queryFn: async () => {
      const response = await api.get<RepairRun[]>('/repair-runs');
      return response.data;
    },
    refetchInterval: (query) => {
      return query.state.data?.some(isActiveRun) ? 2500 : false;
    }
  });
}

export function useProjectRepairRuns(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'repair-runs'],
    queryFn: async () => {
      const response = await api.get<RepairRun[]>(`/projects/${projectId}/repair-runs`);
      return response.data;
    },
    enabled: Boolean(projectId),
    refetchInterval: (query) => {
      return query.state.data?.some(isActiveRun) ? 2500 : false;
    }
  });
}

export function useProposalRepairRuns(proposalId: string) {
  return useQuery({
    queryKey: ['repair-proposals', proposalId, 'repair-runs'],
    queryFn: async () => {
      const response = await api.get<RepairRun[]>(`/repair-proposals/${proposalId}/repair-runs`);
      return response.data;
    },
    enabled: Boolean(proposalId),
    refetchInterval: (query) => {
      return query.state.data?.some(isActiveRun) ? 2500 : false;
    }
  });
}

export function useRepairRun(runId: string) {
  return useQuery({
    queryKey: ['repair-runs', runId],
    queryFn: async () => {
      const response = await api.get<RepairRun>(`/repair-runs/${runId}`);
      return response.data;
    },
    enabled: Boolean(runId),
    refetchInterval: (query) => {
      const run = query.state.data;
      return run && isActiveRun(run) ? 2500 : false;
    }
  });
}

export function useRepairRunReport(runId: string) {
  return useQuery({
    queryKey: ['repair-runs', runId, 'report'],
    queryFn: async () => {
      const response = await api.get<RepairRunReport>(`/repair-runs/${runId}/report`);
      return response.data;
    },
    enabled: Boolean(runId)
  });
}

export function useStartRepairValidation(proposalId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await api.post<RepairRun>(`/repair-proposals/${proposalId}/validate`);
      return response.data;
    },
    onSuccess: (run) => {
      void queryClient.invalidateQueries({ queryKey: ['repair-runs'] });
      void queryClient.invalidateQueries({ queryKey: ['repair-runs', run.id] });
      void queryClient.invalidateQueries({ queryKey: ['repair-proposals', proposalId, 'repair-runs'] });
      void queryClient.invalidateQueries({ queryKey: ['repair-proposals', proposalId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', run.projectId, 'repair-runs'] });
    }
  });
}

export function useCancelRepairRun(runId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await api.post<RepairRun>(`/repair-runs/${runId}/cancel`);
      return response.data;
    },
    onSuccess: (run) => {
      void queryClient.invalidateQueries({ queryKey: ['repair-runs'] });
      void queryClient.invalidateQueries({ queryKey: ['repair-runs', run.id] });
      void queryClient.invalidateQueries({ queryKey: ['repair-proposals', run.repairProposalId, 'repair-runs'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', run.projectId, 'repair-runs'] });
    }
  });
}

function isActiveRun(run: RepairRun) {
  return [
    'PENDING',
    'PREPARING',
    'PATCHING',
    'INSTALLING',
    'TYPECHECKING',
    'LINTING',
    'TESTING',
    'BUILDING',
    'CONTRACT_TESTING',
    'PACT_TESTING',
    'SCANNING',
    'VERIFYING'
  ].includes(run.status);
}

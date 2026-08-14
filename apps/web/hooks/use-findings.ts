'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Finding, FindingStatus } from '@/types';

export function useFindings(filters?: { status?: string; severity?: string; projectId?: string }) {
  return useQuery({
    queryKey: ['findings', filters],
    queryFn: async () => {
      const response = await api.get<Finding[]>('/findings', { params: filters });
      return response.data;
    }
  });
}

export function useFinding(findingId: string) {
  return useQuery({
    queryKey: ['findings', findingId],
    queryFn: async () => {
      const response = await api.get<Finding>(`/findings/${findingId}`);
      return response.data;
    },
    enabled: Boolean(findingId)
  });
}

export function useUpdateFindingStatus(findingId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (status: FindingStatus) => {
      const response = await api.patch<Finding>(`/findings/${findingId}/status`, { status });
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['findings'] });
      void queryClient.invalidateQueries({ queryKey: ['findings', findingId] });
    }
  });
}

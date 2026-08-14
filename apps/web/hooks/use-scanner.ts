'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Consumer, ConsumerImpact, ImpactStatus, Scan, ScanReport } from '@/types';

export function useConsumer(consumerId: string) {
  return useQuery({
    queryKey: ['consumers', consumerId],
    queryFn: async () => {
      const response = await api.get<Consumer>(`/consumers/${consumerId}`);
      return response.data;
    },
    enabled: Boolean(consumerId)
  });
}

export function useConsumerScans(consumerId: string) {
  return useQuery({
    queryKey: ['consumers', consumerId, 'scans'],
    queryFn: async () => {
      const response = await api.get<Scan[]>(`/consumers/${consumerId}/scans`);
      return response.data;
    },
    enabled: Boolean(consumerId)
  });
}

export function useScan(scanId: string) {
  return useQuery({
    queryKey: ['scans', scanId],
    queryFn: async () => {
      const response = await api.get<Scan>(`/scans/${scanId}`);
      return response.data;
    },
    enabled: Boolean(scanId)
  });
}

export function useScanReport(scanId: string) {
  return useQuery({
    queryKey: ['scans', scanId, 'report'],
    queryFn: async () => {
      const response = await api.get<ScanReport>(`/scans/${scanId}/report`);
      return response.data;
    },
    enabled: Boolean(scanId)
  });
}

export function useConsumerImpacts(consumerId: string) {
  return useQuery({
    queryKey: ['consumers', consumerId, 'impacts'],
    queryFn: async () => {
      const response = await api.get<ConsumerImpact[]>(`/consumers/${consumerId}/impacts`);
      return response.data;
    },
    enabled: Boolean(consumerId)
  });
}

export function useChangeImpacts(changeId: string) {
  return useQuery({
    queryKey: ['contract-changes', changeId, 'impacts'],
    queryFn: async () => {
      const response = await api.get<ConsumerImpact[]>(`/contract-changes/${changeId}/impacts`);
      return response.data;
    },
    enabled: Boolean(changeId)
  });
}

export function useImpact(impactId: string) {
  return useQuery({
    queryKey: ['impacts', impactId],
    queryFn: async () => {
      const response = await api.get<ConsumerImpact>(`/impacts/${impactId}`);
      return response.data;
    },
    enabled: Boolean(impactId)
  });
}

export function useScanLocal(consumerId: string, projectId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await api.post<Scan>(`/consumers/${consumerId}/scans`);
      return response.data;
    },
    onSuccess: (scan) => {
      invalidateScanData(queryClient, consumerId, scan.id, projectId);
    }
  });
}

export function useScanArchive(consumerId: string, projectId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.post<Scan>(`/consumers/${consumerId}/scans/archive`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      return response.data;
    },
    onSuccess: (scan) => {
      invalidateScanData(queryClient, consumerId, scan.id, projectId);
    }
  });
}

export function useUpdateImpactStatus(impactId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (status: ImpactStatus) => {
      const response = await api.patch<ConsumerImpact>(`/impacts/${impactId}/status`, { status });
      return response.data;
    },
    onSuccess: (impact) => {
      void queryClient.invalidateQueries({ queryKey: ['impacts', impactId] });
      void queryClient.invalidateQueries({ queryKey: ['consumers', impact.consumerId, 'impacts'] });
      void queryClient.invalidateQueries({ queryKey: ['contract-changes', impact.contractChangeId, 'impacts'] });
    }
  });
}

function invalidateScanData(
  queryClient: ReturnType<typeof useQueryClient>,
  consumerId: string,
  scanId: string,
  projectId?: string
) {
  void queryClient.invalidateQueries({ queryKey: ['consumers', consumerId] });
  void queryClient.invalidateQueries({ queryKey: ['consumers', consumerId, 'scans'] });
  void queryClient.invalidateQueries({ queryKey: ['consumers', consumerId, 'impacts'] });
  void queryClient.invalidateQueries({ queryKey: ['scans', scanId] });
  void queryClient.invalidateQueries({ queryKey: ['projects'] });
  if (projectId) {
    void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
    void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'consumers'] });
  }
}

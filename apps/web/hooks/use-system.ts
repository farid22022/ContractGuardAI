'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { PlatformMetrics, SystemHealth } from '@/types';

export function useSystemHealth() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: async () => {
      const response = await api.get<SystemHealth>('/health/system');
      return response.data;
    },
    refetchInterval: 15000
  });
}

export function usePlatformMetrics() {
  return useQuery({
    queryKey: ['system', 'metrics'],
    queryFn: async () => {
      const response = await api.get<PlatformMetrics>('/metrics');
      return response.data;
    },
    refetchInterval: 15000
  });
}

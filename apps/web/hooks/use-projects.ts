'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import {
  ApiProvider,
  Consumer,
  ConsumerInput,
  Project,
  ProjectInput,
  ProjectSummary,
  ProviderInput
} from '@/types';

export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const response = await api.get<ProjectSummary[]>('/projects');
      return response.data;
    }
  });
}

export function useProject(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId],
    queryFn: async () => {
      const response = await api.get<Project>(`/projects/${projectId}`);
      return response.data;
    },
    enabled: Boolean(projectId)
  });
}

export function useProviders(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'providers'],
    queryFn: async () => {
      const response = await api.get<ApiProvider[]>(`/projects/${projectId}/providers`);
      return response.data;
    },
    enabled: Boolean(projectId)
  });
}

export function useConsumers(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'consumers'],
    queryFn: async () => {
      const response = await api.get<Consumer[]>(`/projects/${projectId}/consumers`);
      return response.data;
    },
    enabled: Boolean(projectId)
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ProjectInput) => {
      const response = await api.post<Project>('/projects', input);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
    }
  });
}

export function useUpdateProject(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ProjectInput) => {
      const response = await api.patch<Project>(`/projects/${projectId}`, input);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
    }
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (projectId: string) => {
      const response = await api.delete<{ success: boolean }>(`/projects/${projectId}`);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
    }
  });
}

export function useCreateProvider(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ProviderInput) => {
      const response = await api.post<ApiProvider>(`/projects/${projectId}/providers`, input);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'providers'] });
    }
  });
}

export function useUpdateProvider(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: ProviderInput }) => {
      const response = await api.patch<ApiProvider>(`/providers/${id}`, input);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'providers'] });
    }
  });
}

export function useDeleteProvider(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete<{ success: boolean }>(`/providers/${id}`);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'providers'] });
    }
  });
}

export function useCreateConsumer(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ConsumerInput) => {
      const response = await api.post<Consumer>(`/projects/${projectId}/consumers`, input);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'consumers'] });
    }
  });
}

export function useUpdateConsumer(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: ConsumerInput }) => {
      const response = await api.patch<Consumer>(`/consumers/${id}`, input);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'consumers'] });
    }
  });
}

export function useDeleteConsumer(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete<{ success: boolean }>(`/consumers/${id}`);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'consumers'] });
    }
  });
}

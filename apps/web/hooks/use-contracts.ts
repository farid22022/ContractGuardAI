'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import {
  ComparisonResult,
  Contract,
  ContractChange,
  ContractInput,
  ContractSummary,
  ContractVersion,
  ContractVersionInput,
  ValidationResult
} from '@/types';

export function useContracts(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'contracts'],
    queryFn: async () => {
      const response = await api.get<ContractSummary[]>(`/projects/${projectId}/contracts`);
      return response.data;
    },
    enabled: Boolean(projectId)
  });
}

export function useContract(contractId: string) {
  return useQuery({
    queryKey: ['contracts', contractId],
    queryFn: async () => {
      const response = await api.get<Contract>(`/contracts/${contractId}`);
      return response.data;
    },
    enabled: Boolean(contractId)
  });
}

export function useContractVersions(contractId: string) {
  return useQuery({
    queryKey: ['contracts', contractId, 'versions'],
    queryFn: async () => {
      const response = await api.get<ContractVersion[]>(`/contracts/${contractId}/versions`);
      return response.data;
    },
    enabled: Boolean(contractId)
  });
}

export function useContractChanges(contractId: string) {
  return useQuery({
    queryKey: ['contracts', contractId, 'changes'],
    queryFn: async () => {
      const response = await api.get<ContractChange[]>(`/contracts/${contractId}/changes`);
      return response.data;
    },
    enabled: Boolean(contractId)
  });
}

export function useValidateSpecification() {
  return useMutation({
    mutationFn: async ({ specification, fileName }: { specification: string; fileName?: string }) => {
      const response = await api.post<ValidationResult>('/contracts/validate', {
        specification,
        fileName
      });
      return response.data;
    }
  });
}

export function useCreateContract(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ContractInput) => {
      const response = await api.post<Contract>(`/projects/${projectId}/contracts`, input);
      return response.data;
    },
    onSuccess: (contract) => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'contracts'] });
      void queryClient.invalidateQueries({ queryKey: ['contracts', contract.id] });
    }
  });
}

export function useUpdateContract(projectId: string, contractId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Pick<ContractInput, 'name' | 'description'>) => {
      const response = await api.patch<Contract>(`/contracts/${contractId}`, input);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'contracts'] });
      void queryClient.invalidateQueries({ queryKey: ['contracts', contractId] });
    }
  });
}

export function useDeleteContract(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (contractId: string) => {
      const response = await api.delete<{ success: boolean }>(`/contracts/${contractId}`);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'contracts'] });
    }
  });
}

export function useCreateContractVersion(projectId: string, contractId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ContractVersionInput) => {
      const response = await api.post<ContractVersion>(`/contracts/${contractId}/versions`, input);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'contracts'] });
      void queryClient.invalidateQueries({ queryKey: ['contracts', contractId] });
      void queryClient.invalidateQueries({ queryKey: ['contracts', contractId, 'versions'] });
    }
  });
}

export function useCompareContract(contractId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { oldVersionId: string; newVersionId: string }) => {
      const response = await api.post<ComparisonResult>(`/contracts/${contractId}/compare`, input);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['contracts', contractId] });
      void queryClient.invalidateQueries({ queryKey: ['contracts', contractId, 'changes'] });
      void queryClient.invalidateQueries({ queryKey: ['findings'] });
    }
  });
}

import axios from 'axios';
import { api } from './api';
import { User } from '@/types';

export type RegisterInput = {
  name: string;
  email: string;
  password: string;
};

export type LoginInput = {
  email: string;
  password: string;
};

export async function register(input: RegisterInput) {
  const response = await api.post<User>('/auth/register', input);
  return response.data;
}

export async function login(input: LoginInput) {
  const response = await api.post<User>('/auth/login', input);
  return response.data;
}

export async function logout() {
  const response = await api.post<{ success: boolean }>('/auth/logout');
  return response.data;
}

export async function currentUser() {
  try {
    const response = await api.get<User>('/auth/me');
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      await api.post('/auth/logout').catch(() => undefined);
    }

    throw error;
  }
}

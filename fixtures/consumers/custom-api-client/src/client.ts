import axios from 'axios';

export const api = axios.create({
  baseURL: 'https://api.example.com',
});

export async function getUser(id: string) {
  const response = await api.get(`/users/${id}`);
  return response.data;
}

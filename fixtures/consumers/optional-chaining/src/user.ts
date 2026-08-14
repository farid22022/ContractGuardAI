import axios from 'axios';

export async function loadUser(id: string) {
  const response = await axios.get(`/users/${id}`);
  return response?.data?.email;
}

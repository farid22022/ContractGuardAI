import axios from 'axios';

export async function checkUser(id: string) {
  const response = await axios.get(`/users/${id}`);
  const user = response.data;
  return user.status === 'inactive';
}

import axios from 'axios';

export async function loadUser(id: string) {
  const response = await axios.get(`/users/${id}`);
  console.log(response.data.email);
  return response.data;
}

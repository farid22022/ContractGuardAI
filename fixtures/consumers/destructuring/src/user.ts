import axios from 'axios';

export async function loadUser(id: string) {
  const response = await axios.get(`/users/${id}`);
  const { email, name } = response.data;
  return `${name} <${email}>`;
}

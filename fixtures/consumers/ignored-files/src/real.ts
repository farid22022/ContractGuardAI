import axios from 'axios';

export async function real() {
  const response = await axios.get('/users');
  return response.data.name;
}

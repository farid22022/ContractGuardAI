import axios from 'axios';

export async function loadFromPath(path: string) {
  const response = await axios.get(path);
  return response.data;
}

import axios from 'axios';

export async function createUser(name: string) {
  await axios.post('/users', {
    name,
  });
}

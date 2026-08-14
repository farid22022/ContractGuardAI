import { getUser } from './api';

export async function render(id: string) {
  const user = await getUser(id);
  console.log(user.email);
}

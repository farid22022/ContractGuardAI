import { getUser } from './client';

export async function showUser(id: string) {
  const user = await getUser(id);
  return user.email.toLowerCase();
}

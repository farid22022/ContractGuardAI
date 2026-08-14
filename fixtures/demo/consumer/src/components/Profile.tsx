import { getUser } from '../lib/api';

export async function Profile({ id }: { id: number }) {
  const user = await getUser(id);
  const email = user.email;

  return `${user.name} <${email}>`;
}

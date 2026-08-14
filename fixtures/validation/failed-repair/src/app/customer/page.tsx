import { getUser } from '../../lib/api';

export async function CustomerPage({ id }: { id: string }) {
  const user = await getUser(id);

  console.log(user.email);

  return <div>{user.email}</div>;
}

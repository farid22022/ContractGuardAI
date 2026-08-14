export type User = {
  id: number;
  name: string;
  email: string;
};

export async function getUser(id: number): Promise<User> {
  const response = await fetch(`/users/${id}`);
  return response.json() as Promise<User>;
}

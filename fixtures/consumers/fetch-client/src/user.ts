export async function loadUser(id: string) {
  const response = await fetch(`/users/${id}`);
  const data = await response.json();
  console.log(data.email);
  return data;
}

export async function fetchUser(id) {
  const response = await fetch(`/users/${id}`);
  const data = await response.json();
  return data.email;
}

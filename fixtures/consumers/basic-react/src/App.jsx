import axios from 'axios';

export function App({ id }) {
  async function load() {
    const response = await axios.get(`/users/${id}`);
    console.log(response.data.email);
  }

  load();
  return <main>Customer</main>;
}

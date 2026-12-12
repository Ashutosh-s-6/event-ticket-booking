import { connectTestDatabase } from "../test-database.js";

export default async function setup() {
  const client = await connectTestDatabase();
  await client.end();
}

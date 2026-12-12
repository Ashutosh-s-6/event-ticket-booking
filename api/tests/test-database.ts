import { Client } from "pg";

const testDatabase = "event_tickets_test";
const testRole = "event_tickets_test";

export function requireTestDatabaseUrl(value: string | undefined): string {
  if (!value) throw new Error("TEST_DATABASE_URL is required for integration tests.");

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("TEST_DATABASE_URL must be a PostgreSQL URL.");
  }

  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    url.hostname !== "127.0.0.1" ||
    url.pathname !== `/${testDatabase}` ||
    url.username !== testRole ||
    !url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "TEST_DATABASE_URL must target event_tickets_test on 127.0.0.1 with the dedicated password-authenticated test role.",
    );
  }

  return url.href;
}

export async function connectTestDatabase() {
  const connectionString = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const client = new Client({ connectionString, connectionTimeoutMillis: 3000 });

  try {
    await client.connect();
    const { rows: [identity] } = await client.query<{
      database: string;
      role: string;
      superuser: boolean;
    }>(`
      SELECT current_database() AS database, current_user AS role,
             current_setting('is_superuser')::boolean AS superuser
    `);

    if (identity?.database !== testDatabase || identity.role !== testRole || identity.superuser) {
      throw new Error("Unexpected test database or role.");
    }

    return client;
  } catch {
    await client.end().catch(() => {});
    throw new Error("Could not verify the dedicated local PostgreSQL test database and role.");
  }
}

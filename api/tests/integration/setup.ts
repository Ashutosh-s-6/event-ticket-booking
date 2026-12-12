import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { connectTestDatabase, requireTestDatabaseUrl } from "../test-database.js";

export default async function setup() {
  const testDatabaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const client = await connectTestDatabase();
  await client.end();

  const prismaPackage = createRequire(import.meta.url).resolve("prisma/package.json");
  const prismaCli = join(dirname(prismaPackage), "build", "index.js");
  await promisify(execFile)(process.execPath, [prismaCli, "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  });
}

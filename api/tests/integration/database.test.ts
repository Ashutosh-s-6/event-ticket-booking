import { expect, it } from "vitest";
import { connectTestDatabase } from "../test-database.js";

it("runs a query using the isolated PostgreSQL connection", async () => {
  const client = await connectTestDatabase();
  try {
    const result = await client.query("SELECT 1 AS ready");
    expect(result.rows).toEqual([{ ready: 1 }]);
  } finally {
    await client.end();
  }
});

import { randomUUID } from "node:crypto";
import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { createPrismaClient } from "../../src/db/client.js";
import { connectTestDatabase, requireTestDatabaseUrl } from "../test-database.js";

it("registers a regular user with a normalized email and hashed password", async () => {
  const email = `registration-${randomUUID()}@example.com`;
  const password = "word with sp@ce";
  const prisma = createPrismaClient(requireTestDatabaseUrl(process.env.TEST_DATABASE_URL));
  let response;
  try {
    response = await request(createApp(() => prisma)).post("/api/auth/register")
      .set("Origin", "http://127.0.0.1:5173")
      .send({ email: `  ${email.toUpperCase()}  `, password });
  } finally {
    await prisma.$disconnect();
  }

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({ email, role: "USER" });
  expect(response.text).not.toContain(password);

  const client = await connectTestDatabase();
  try {
    const { rows } = await client.query<{ email: string; role: string; password_hash: string }>(
      "SELECT email, role, password_hash FROM users WHERE email = $1",
      [email],
    );

    expect(rows).toEqual([
      { email, role: "USER", password_hash: expect.stringMatching(/^\$argon2id\$/) },
    ]);
    expect(response.text).not.toContain(rows[0].password_hash);
  } finally {
    await client.query("DELETE FROM users WHERE email = $1", [email]).finally(() => client.end());
  }
});

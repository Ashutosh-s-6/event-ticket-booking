import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { createPrismaClient } from "../../src/db/client.js";
import { requireTestDatabaseUrl } from "../test-database.js";

const database = createPrismaClient(requireTestDatabaseUrl(process.env.TEST_DATABASE_URL));
const api = request(createApp(() => database));
const password = "word with sp@ce";
const testEmails: string[] = [];

function register() {
  return api.post("/api/auth/register").set("Origin", "http://127.0.0.1:5173");
}

function testEmail() {
  const email = `registration-${randomUUID()}@example.com`;
  testEmails.push(email);
  return email;
}

afterEach(async () => {
  await database.user.deleteMany({ where: { email: { in: testEmails.splice(0) } } });
});

afterAll(() => database.$disconnect());

it.each([
  ["missing email", "email", { email: undefined }],
  ["malformed email", "email", { email: "invalid-email" }],
  ["missing password", "password", { password: undefined }],
  ["short password", "password", { password: "a".repeat(14) }],
  ["non-string password", "password", { password: 123 }],
] as const)("returns a field error for %s", async (_case, field, invalidInput) => {
  const email = testEmail();
  const response = await register().send({ email, password, ...invalidInput });

  expect(response.status).toBe(400);
  expect(response.body).toMatchObject({
    code: "VALIDATION_ERROR",
    details: { [field]: expect.any(Array) },
  });
  expect(await database.user.count({ where: { email } })).toBe(0);
});

it.each([
  ["exact match", (email: string) => email],
  ["different case and surrounding spaces", (email: string) => `  ${email.toUpperCase()}  `],
] as const)("returns a conflict for a duplicate email with %s", async (_case, duplicateEmail) => {
  const email = testEmail();
  const first = await register().send({ email, password });
  expect(first.status).toBe(201);

  const duplicate = await register().send({ email: duplicateEmail(email), password });

  expect(duplicate.status).toBe(409);
  expect(duplicate.body).toMatchObject({ code: "EMAIL_ALREADY_REGISTERED" });
  expect(await database.user.count({ where: { email } })).toBe(1);
});

it("rejects a supplied administrator role without creating an account", async () => {
  const email = testEmail();
  const response = await register().send({ email, password, role: "ADMIN" });

  expect(response.status).toBe(400);
  expect(response.body).toMatchObject({ code: "VALIDATION_ERROR" });
  expect(await database.user.count({ where: { email } })).toBe(0);
});

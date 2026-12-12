import request from "supertest";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";

const origin = "http://127.0.0.1:5173";

beforeEach(() => vi.stubEnv("APP_ORIGIN", origin));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("returns a JSON error for an unknown API route", async () => {
  const response = await request(createApp()).get("/api/unknown");
  expect(response.status).toBe(404);
  expect(response.type).toBe("application/json");
  expect(response.body).toMatchObject({ code: "NOT_FOUND", message: expect.any(String) });
});

it("returns a JSON validation error for malformed request bodies", async () => {
  const response = await request(createApp()).post("/api/auth/login")
    .set("Origin", origin).type("json").send("{");
  expect(response.status).toBe(400);
  expect(response.type).toBe("application/json");
  expect(response.body).toMatchObject({ code: "VALIDATION_ERROR", message: expect.any(String) });
});

it("reports an oversized request as JSON without exposing its contents", async () => {
  const response = await request(createApp()).post("/api/auth/register")
    .set("Origin", origin).send({ password: "x".repeat(110_000) });
  expect(response.status).toBe(413);
  expect(response.body).toMatchObject({ code: "PAYLOAD_TOO_LARGE", message: expect.any(String) });
});

it("returns a generic JSON error if an auth handler unexpectedly fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const app = createApp(() => { throw new Error("private diagnostic"); });
  const response = await request(app).post("/api/auth/login")
    .set("Origin", origin).send({ email: "member@example.com", password: "a valid input" });
  expect(response.status).toBe(500);
  expect(response.body).toMatchObject({ code: "INTERNAL_ERROR", message: expect.any(String) });
  expect(response.text).not.toContain("private diagnostic");
});

it.each([
  { route: "login", maximum: 20, other: "register" },
  { route: "register", maximum: 12, other: "login" },
])("limits $route independently and supplies Retry-After", async ({ route, maximum, other }) => {
  const api = request(createApp());
  for (let attempt = 0; attempt < maximum; attempt++) {
    const response = await api.post(`/api/auth/${route}`).set("Origin", origin).send({});
    expect(response.status).toBe(400);
  }

  const blocked = await api.post(`/api/auth/${route}`).set("Origin", origin).send({});
  expect(blocked.status).toBe(429);
  expect(blocked.body).toMatchObject({ code: "RATE_LIMITED", message: expect.any(String) });
  expect(Number(blocked.get("Retry-After"))).toBeGreaterThan(0);

  const separate = await api.post(`/api/auth/${other}`).set("Origin", origin).send({});
  expect(separate.status).toBe(400);
});

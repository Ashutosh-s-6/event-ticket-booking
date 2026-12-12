import { randomBytes, randomUUID } from "node:crypto";
import { argon2id, hash } from "argon2";
import express from "express";
import request, { type Response } from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { createPrismaClient } from "../../src/db/client.js";
import { requireTestDatabaseUrl } from "../test-database.js";

const origin = "http://127.0.0.1:5173";
const email = `login-${randomUUID()}@example.com`;
const password = "  word with sp@ce  ";
const database = createPrismaClient(requireTestDatabaseUrl(process.env.TEST_DATABASE_URL));
const app = createApp(() => database);
let userId: string;

beforeAll(async () => {
  vi.stubEnv("APP_ORIGIN", origin);
  vi.stubEnv("AUTH_SECRET", randomBytes(32).toString("hex"));
  const user = await database.user.create({
    data: { email, passwordHash: await hash(password, { type: argon2id }) },
  });
  userId = user.id;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await database.user.deleteMany({ where: { email } }).finally(() => database.$disconnect());
});

function cookie(response: Response, name: string) {
  const headers: unknown = response.headers["set-cookie"];
  const header = Array.isArray(headers) && headers.find(
    (line): line is string => typeof line === "string" && line.startsWith(`${name}=`),
  );
  if (!header) throw new Error(`Missing ${name} cookie.`);
  return header;
}

function cookiePair(response: Response, name: string) {
  return cookie(response, name).split(";", 1)[0];
}

function logIn() {
  return request(app).post("/api/auth/login").set("Origin", origin).send({ email, password });
}

it("requires CSRF to sign out and clears the browser's session and CSRF cookies", async () => {
  const browser = request.agent(app);
  const login = await browser.post("/api/auth/login").set("Origin", origin).send({ email, password });
  expect(login.status).toBe(200);
  const csrf = cookiePair(login, "event_csrf").slice("event_csrf=".length);

  expect((await browser.post("/api/auth/logout").set("Origin", origin)).status).toBe(403);
  const logout = await browser.post("/api/auth/logout").set("Origin", origin).set("X-CSRF-Token", csrf);
  expect(logout.status).toBe(204);
  expect(cookiePair(logout, "event_session")).toBe("event_session=");
  expect(cookiePair(logout, "event_csrf")).toBe("event_csrf=");
  expect((await browser.get("/api/auth/me")).status).toBe(401);
});

it("signs in with a normalized email and restores the current user from the session cookie", async () => {
  const browser = request.agent(app);
  const login = await browser
    .post("/api/auth/login")
    .set("Origin", origin)
    .send({ email: `  ${email.toUpperCase()}  `, password });

  expect(login.status).toBe(200);
  expect(login.body).toEqual({ id: userId, email, role: "USER" });
  expect(cookie(login, "event_session")).toMatch(/; HttpOnly(?:;|$)/);
  expect(cookie(login, "event_session")).toMatch(/; Max-Age=3600(?:;|$)/);
  expect(cookie(login, "event_csrf")).not.toMatch(/; HttpOnly(?:;|$)/);

  const session = await browser.get("/api/auth/me");
  expect(session.status).toBe(200);
  expect(session.body).toEqual(login.body);
});

it("sets Secure and SameSite cookies on the configured HTTPS origin", async () => {
  const httpsOrigin = "https://tickets.example.com";
  vi.stubEnv("APP_ORIGIN", httpsOrigin);
  try {
    const response = await request(app)
      .post("/api/auth/login")
      .set("Origin", httpsOrigin)
      .send({ email, password });

    expect(response.status).toBe(200);
    for (const name of ["event_session", "event_csrf"]) {
      expect(cookie(response, name)).toMatch(/; Secure(?:;|$)/);
      expect(cookie(response, name)).toMatch(/; SameSite=Lax(?:;|$)/);
    }
  } finally {
    vi.stubEnv("APP_ORIGIN", origin);
  }
});

it("restores a production session and protects writes behind a TLS-terminating proxy", async () => {
  const publicOrigin = "https://weekend.example.com";
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("RENDER", "true");
  vi.stubEnv("APP_ORIGIN", publicOrigin);
  const site = request(createApp(() => database));
  try {
    const login = await site.post("/api/auth/login")
      .set("Origin", publicOrigin).set("X-Forwarded-For", "203.0.113.8").set("X-Forwarded-Proto", "https")
      .send({ email, password });
    expect(login.status).toBe(200);
    expect(cookie(login, "event_session")).toMatch(/; HttpOnly; Secure; SameSite=Lax$/);
    expect(cookie(login, "event_csrf")).toMatch(/; Secure; SameSite=Lax$/);
    const csrf = cookiePair(login, "event_csrf");
    const cookies = `${cookiePair(login, "event_session")}; ${csrf}`;
    const restored = await site.get("/api/auth/me").set("Cookie", cookies);
    expect(restored.body).toEqual(login.body);
    expect(restored.headers["cache-control"]).toBe("no-store");
    const logout = () => site.post("/api/auth/logout").set("Cookie", cookies);
    const missingToken = await logout().set("Origin", publicOrigin);
    expect(missingToken.body.code).toBe("INVALID_CSRF_TOKEN");
    const token = csrf.slice("event_csrf=".length);
    const foreign = await logout().set("Origin", "https://other.example.com").set("X-CSRF-Token", token);
    expect(foreign.body.code).toBe("FORBIDDEN_ORIGIN");
    expect((await logout().set("Origin", publicOrigin).set("X-CSRF-Token", token)).status).toBe(204);
  } finally {
    vi.stubEnv("APP_ORIGIN", origin);
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RENDER", undefined);
  }
});

it("returns the same failure for a wrong password and an unknown email", async () => {
  const api = request(app);
  const wrongPassword = await api.post("/api/auth/login").set("Origin", origin)
    .send({ email, password: password.trim() });
  const unknownEmail = await api.post("/api/auth/login").set("Origin", origin)
    .send({ email: `unknown-${email}`, password });

  for (const response of [wrongPassword, unknownEmail]) {
    expect(response.status).toBe(401);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.body).toMatchObject({ code: "INVALID_CREDENTIALS" });
  }
  expect(wrongPassword.body).toEqual(unknownEmail.body);
});

it("returns field details for invalid login input", async () => {
  const response = await request(app).post("/api/auth/login").set("Origin", origin)
    .send({ email: "invalid", password: 12 });

  expect(response.status).toBe(400);
  expect(response.body).toMatchObject({
    code: "VALIDATION_ERROR",
    details: { email: expect.any(Array), password: expect.any(Array) },
  });
});

it.each(["register", "login"])("rejects cross-origin %s requests", async (route) => {
  const foreignEmail = `foreign-${email}`;
  try {
    const response = await request(app).post(`/api/auth/${route}`)
      .set("Origin", "https://other.example.com")
      .send({ email: foreignEmail, password });

    expect(response.status).toBe(403);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(await database.user.count({ where: { email: foreignEmail } })).toBe(0);
  } finally {
    await database.user.deleteMany({ where: { email: foreignEmail } });
  }
});

it("rejects a missing or malformed session cookie", async () => {
  const api = request(app);
  expect((await api.get("/api/auth/me")).status).toBe(401);
  expect((await api.get("/api/auth/me").set("Cookie", "event_session=invalid")).status).toBe(401);
});

it("rejects a tampered or expired session even when the cookie is still supplied", async () => {
  const login = await logIn();
  expect(login.status).toBe(200);
  const session = cookiePair(login, "event_session");
  const signatureStart = session.lastIndexOf(".") + 1;
  const replacement = session[signatureStart] === "a" ? "b" : "a";
  const tampered = session.slice(0, signatureStart) + replacement + session.slice(signatureStart + 1);
  expect((await request(app).get("/api/auth/me").set("Cookie", tampered)).status).toBe(401);

  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(Date.now() + 61 * 60 * 1000);
    expect((await request(app).get("/api/auth/me").set("Cookie", session)).status).toBe(401);
  } finally {
    vi.useRealTimers();
  }
});

it("requires the matching session-bound CSRF token on authenticated writes", async () => {
  const login = await logIn();
  expect(login.status).toBe(200);
  const otherLogin = await logIn();
  expect(otherLogin.status).toBe(200);
  const session = cookiePair(login, "event_session");
  const csrf = cookiePair(login, "event_csrf");
  const otherCsrf = cookiePair(otherLogin, "event_csrf");

  const { authenticationMiddleware } = await import("../../src/middleware/authentication.js");
  const guardedApp = express();
  guardedApp.post("/write", ...authenticationMiddleware((id: string) =>
    database.user.findUnique({ where: { id }, select: { id: true, email: true, role: true } }),
  ), (_request, response) => response.sendStatus(204));

  const post = () => request(guardedApp).post("/write").set("Origin", origin);
  expect((await post().set("Cookie", `${session}; ${csrf}`)).status).toBe(403);
  expect((await post().set("Cookie", `${session}; ${otherCsrf}`)
    .set("X-CSRF-Token", otherCsrf.slice("event_csrf=".length))).status).toBe(403);
  expect((await post().set("Cookie", `${session}; ${csrf}`)
    .set("X-CSRF-Token", csrf.slice("event_csrf=".length))).status).toBe(204);
});

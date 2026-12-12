import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";

const origin = "https://weekend.example.com";
const frontend = mkdtempSync(join(tmpdir(), "weekend-production-"));
const index = '<!doctype html><div id="root"></div>';
writeFileSync(join(frontend, "index.html"), index);
mkdirSync(join(frontend, "assets"));
writeFileSync(join(frontend, "assets", "app.js"), 'console.log("built");');

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("APP_ORIGIN", origin);
  vi.stubEnv("TRUSTED_PROXIES", "");
});
afterEach(() => vi.unstubAllEnvs());
afterAll(() => rmSync(frontend, { recursive: true, force: true }));

it("serves built assets and returns the app shell for refreshes on every browser route", async () => {
  const site = request(createApp(undefined, frontend));
  for (const path of ["/", "/bookings", "/admin", "/register", "/sign-in?from=bookings"]) {
    const page = await site.get(path).set("Accept", "text/html");
    expect(page.status).toBe(200);
    expect(page.type).toBe("text/html");
    expect(page.text).toBe(index);
    expect(page.headers["cache-control"]).toContain("no-cache");
  }
  const asset = await site.get("/assets/app.js");
  expect(asset.status).toBe(200);
  expect(asset.text).toContain('console.log("built")');
  expect((await site.get("/assets/missing.js").set("Accept", "text/html")).status).toBe(404);
});

it("keeps API responses and unknown browser routes out of the HTML fallback", async () => {
  const site = request(createApp(undefined, frontend));
  const health = await site.get("/api/health").set("Accept", "text/html");
  expect(health.body).toEqual({ status: "ok" });
  const unknownApi = await site.get("/api/unknown").set("Accept", "text/html");
  expect(unknownApi.status).toBe(404);
  expect(unknownApi.body.code).toBe("NOT_FOUND");
  expect((await site.get("/unknown").set("Accept", "text/html")).status).toBe(404);
});

it.each([{ render: "true", otherStatus: 400 }, { render: undefined, otherStatus: 429 }])(
  "uses independent client IP limits only behind the Render ingress",
  async ({ render, otherStatus }) => {
    vi.stubEnv("RENDER", render);
    const site = request(createApp());
    const attempt = (forwarded: string) => site.post("/api/auth/login")
      .set("Origin", origin).set("X-Forwarded-For", forwarded).send({});
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      for (let index = 1; index <= 20; index++) {
        const response = await attempt(`198.51.100.${index}, 203.0.113.8`);
        expect(response.status).toBe(400);
      }
      const blocked = await attempt("198.51.100.21, 203.0.113.8");
      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe("RATE_LIMITED");
      expect(await attempt("198.51.100.21, 203.0.113.9").then(({ status }) => status)).toBe(otherStatus);
      if (render) expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  },
);

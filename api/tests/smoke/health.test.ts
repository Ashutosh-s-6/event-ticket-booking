import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "../../src/app.js";

it("answers the API health check", async () => {
  const response = await request(createApp()).get("/api/health");

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
});

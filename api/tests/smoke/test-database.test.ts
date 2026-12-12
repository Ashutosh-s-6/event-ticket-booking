import { describe, expect, it } from "vitest";
import { requireTestDatabaseUrl } from "../test-database.js";

describe("test database configuration", () => {
  it.each([
    undefined,
    "invalid",
    "postgresql://event_tickets_test:example@127.0.0.1/event_tickets_dev",
    "postgresql://postgres:example@127.0.0.1/event_tickets_test",
    "postgresql://event_tickets_test:example@database.example/event_tickets_test",
    "postgresql://event_tickets_test:example@127.0.0.1/event_tickets_test?user=postgres",
  ])("rejects unsafe or missing configuration (%s)", (value) => {
    expect(() => requireTestDatabaseUrl(value)).toThrow("TEST_DATABASE_URL");
  });

  it("accepts the dedicated loopback database and role", () => {
    const url = "postgresql://event_tickets_test:example@127.0.0.1:5432/event_tickets_test";
    expect(requireTestDatabaseUrl(url)).toBe(url);
  });
});

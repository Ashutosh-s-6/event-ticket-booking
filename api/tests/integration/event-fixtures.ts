import { randomBytes, randomUUID } from "node:crypto";
import { argon2id, hash } from "argon2";
import request from "supertest";
import { afterAll, beforeAll, expect, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { createPrismaClient } from "../../src/db/client.js";
import { requireTestDatabaseUrl } from "../test-database.js";

const origin = "http://127.0.0.1:5173";
type Actor = "ADMIN" | "USER" | "OTHER";

export function eventFixtures({ secondUser = false } = {}) {
  const database = createPrismaClient(requireTestDatabaseUrl(process.env.TEST_DATABASE_URL));
  const api = request(createApp(() => database));
  const eventIds: string[] = [];
  const userIds: string[] = [];
  const sessions = new Map<Actor, { cookies: string[]; csrf: string }>();
  const password = "event fixture password";

  async function signIn(actor: Actor) {
    const email = `events-${randomUUID()}@example.com`;
    const role = actor === "ADMIN" ? "ADMIN" : "USER";
    const user = await database.user.create({ data: { email, role, passwordHash: await hash(password, { type: argon2id }) } });
    userIds.push(user.id);
    const response = await api.post("/api/auth/login").set("Origin", origin).send({ email, password });
    expect(response.status).toBe(200);
    const headers: unknown = response.headers["set-cookie"];
    if (!Array.isArray(headers)) throw new Error("Expected login cookies.");
    const cookies = headers.map((header: string) => header.split(";", 1)[0]);
    const csrf = cookies.find((pair) => pair.startsWith("event_csrf="))?.slice("event_csrf=".length);
    if (!csrf) throw new Error("Expected a CSRF cookie.");
    sessions.set(actor, { cookies, csrf });
    return user.id;
  }

  let regularUserId: string;
  beforeAll(async () => {
    vi.stubEnv("AUTH_SECRET", randomBytes(32).toString("hex"));
    await signIn("ADMIN");
    regularUserId = await signIn("USER");
    if (secondUser) await signIn("OTHER");
  });

  afterAll(async () => {
    try {
      if (eventIds.length) {
        await database.booking.deleteMany({ where: { eventId: { in: eventIds } } });
        await database.event.deleteMany({ where: { id: { in: eventIds } } });
      }
      await database.user.deleteMany({ where: { id: { in: userIds } } });
    } finally {
      await database.$disconnect();
      vi.unstubAllEnvs();
    }
  });

  function as(actor: Actor, method: "get" | "post" | "put" | "delete", path: string, csrf = true) {
    const session = sessions.get(actor);
    if (!session) throw new Error("Missing test login.");
    const call = api[method](path).set("Origin", origin).set("Cookie", session.cookies.join("; "));
    return csrf ? call.set("X-CSRF-Token", session.csrf) : call;
  }

  function payload() {
    return {
      code: randomUUID().toUpperCase(),
      name: "Community Concert",
      venue: "Central Hall",
      category: "CONCERT",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      ticketPricePaise: 1000,
      availableSeats: 10,
    };
  }

  async function createEvent(input: Partial<ReturnType<typeof payload>> = {}) {
    const event = { ...payload(), ...input };
    const response = await as("ADMIN", "post", "/api/events").send(event);
    if (response.status === 201 && typeof response.body.id === "string") eventIds.push(response.body.id);
    expect(response.status).toBe(201);
    return { ...event, id: response.body.id as string };
  }

  function bookFixture(eventId: string, status: "CONFIRMED" | "CANCELLED") {
    return database.booking.create({
      data: { eventId, status, userId: regularUserId, ticketCount: 1, totalPricePaise: 1000n },
    });
  }

  return { api, as, bookFixture, createEvent, database, payload, userIds };
}

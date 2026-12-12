import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { eventFixtures } from "./event-fixtures.js";

const { api, as, bookFixture, createEvent, database, payload, userIds } = eventFixtures();

it("allows only admins to list upcoming and past inventory", async () => {
  const past = await createEvent({ startsAt: "2020-01-01T12:00:00.000Z" });
  const upcoming = await createEvent();
  expect((await api.get("/api/events/manage")).status).toBe(401);
  expect((await as("USER", "get", "/api/events/manage")).status).toBe(403);

  const response = await as("ADMIN", "get", "/api/events/manage");
  expect(response.status).toBe(200);
  expect(response.body).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: past.id }),
    expect.objectContaining({ id: upcoming.id }),
  ]));
});

it("requires a session to create events and a CSRF token for authenticated writes", async () => {
  expect((await api.post("/api/events").send(payload())).status).toBe(401);
  const response = await as("ADMIN", "post", "/api/events", false).send(payload());
  expect(response.status).toBe(403);
  expect(response.body.code).toBe("INVALID_CSRF_TOKEN");
});

it.each([
  ["post", "/api/events"],
  ["put", `/api/events/${randomUUID()}`],
  ["delete", `/api/events/${randomUUID()}`],
  ["post", `/api/events/${randomUUID()}/add-seats`],
] as const)("forbids regular users from calling %s %s", async (method, path) => {
  const response = await as("USER", method, path).send(payload());
  expect(response.status).toBe(403);
  expect(response.body.code).toBe("ADMIN_REQUIRED");
});

it("creates an event with a normalized code, free price, and zero seats", async () => {
  const code = randomUUID().toUpperCase();
  const event = await createEvent({ code: ` ${code.toLowerCase()} `, ticketPricePaise: 0, availableSeats: 0, category: "OTHER" });
  expect(await database.event.findUnique({ where: { id: event.id } })).toMatchObject({
    code, category: "OTHER", ticketPricePaise: 0, availableSeats: 0,
    startsAt: new Date(event.startsAt),
  });
});

it("rejects malformed event details and an unsupported category", async () => {
  const input = { ...payload(), startsAt: "tomorrow", category: "MUSIC", ticketPricePaise: -1, availableSeats: 1.5 };
  const response = await as("ADMIN", "post", "/api/events").send(input);
  expect(response.status).toBe(400);
  expect(response.body.details).toMatchObject({
    startsAt: expect.any(Array), category: expect.any(Array),
    ticketPricePaise: expect.any(Array), availableSeats: expect.any(Array),
  });
});

it("rejects creating or updating to a code already held by a different event", async () => {
  const first = await createEvent();
  const second = await createEvent();
  const duplicateCode = `  ${first.code.toLowerCase()}  `;
  const create = await as("ADMIN", "post", "/api/events").send({ ...payload(), code: duplicateCode });
  const update = await as("ADMIN", "put", `/api/events/${second.id}`).send({ code: duplicateCode });

  for (const response of [create, update]) {
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("EVENT_CODE_ALREADY_EXISTS");
  }
  expect((await database.event.findUnique({ where: { id: second.id } }))?.code).toBe(second.code);
});

it("lets admins update details and reschedule an event with only cancelled bookings", async () => {
  const event = await createEvent();
  await bookFixture(event.id, "CANCELLED");
  const startsAt = new Date(Date.parse(event.startsAt) + 86_400_000).toISOString();
  const response = await as("ADMIN", "put", `/api/events/${event.id}`)
    .send({ code: ` ${event.code.toLowerCase()} `, name: "New name", startsAt });

  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ code: event.code, name: "New name", startsAt, availableSeats: event.availableSeats });
});

it("keeps the start time fixed with confirmed bookings while allowing other edits", async () => {
  const event = await createEvent();
  await bookFixture(event.id, "CONFIRMED");
  const response = await as("ADMIN", "put", `/api/events/${event.id}`)
    .send({ startsAt: new Date(Date.parse(event.startsAt) + 86_400_000).toISOString(), name: "Rejected name" });

  expect(response.status).toBe(409);
  expect(response.body.code).toBe("EVENT_HAS_CONFIRMED_BOOKINGS");
  const otherEdit = await as("ADMIN", "put", `/api/events/${event.id}`).send({ name: "Allowed name", startsAt: event.startsAt });
  expect(otherEdit.status).toBe(200);
  expect(otherEdit.body).toMatchObject({ startsAt: event.startsAt, name: "Allowed name" });
});

it("rejects changing available seats through event edits", async () => {
  const event = await createEvent();
  const response = await as("ADMIN", "put", `/api/events/${event.id}`).send({ availableSeats: 42 });
  expect(response.status).toBe(400);
  expect((await database.event.findUnique({ where: { id: event.id } }))?.availableSeats).toBe(event.availableSeats);
});

it("deletes an event without booking history", async () => {
  const event = await createEvent();
  expect((await as("ADMIN", "delete", `/api/events/${event.id}`)).status).toBe(204);
  expect(await database.event.findUnique({ where: { id: event.id } })).toBeNull();
});

it.each(["CONFIRMED", "CANCELLED"] as const)("preserves events with %s booking history", async (status) => {
  const event = await createEvent();
  const booking = await bookFixture(event.id, status);
  const response = await as("ADMIN", "delete", `/api/events/${event.id}`);

  expect(response.status).toBe(409);
  expect(response.body.code).toBe("EVENT_HAS_BOOKINGS");
  expect(await database.booking.findUnique({ where: { id: booking.id } })).not.toBeNull();
});

it("preserves both seat additions when two admin requests overlap", async () => {
  const event = await createEvent({ availableSeats: 0 });
  const path = `/api/events/${event.id}/add-seats`;
  const responses = await Promise.all([3, 5].map((seats) => as("ADMIN", "post", path).send({ seats })));

  expect(responses.map(({ status }) => status)).toEqual([200, 200]);
  expect((await database.event.findUnique({ where: { id: event.id } }))?.availableSeats).toBe(8);
});

it.each([0, -1, 1.5])("rejects adding %s seats and preserves availability", async (seats) => {
  const event = await createEvent();
  const response = await as("ADMIN", "post", `/api/events/${event.id}/add-seats`).send({ seats });
  expect(response.status).toBe(400);
  expect((await database.event.findUnique({ where: { id: event.id } }))?.availableSeats).toBe(event.availableSeats);
});

it("rejects additions that would exceed the database inventory limit", async () => {
  const event = await createEvent({ availableSeats: 2_147_483_647 });
  const response = await as("ADMIN", "post", `/api/events/${event.id}/add-seats`).send({ seats: 1 });
  expect(response.status).toBe(409);
  expect((await database.event.findUnique({ where: { id: event.id } }))?.availableSeats).toBe(event.availableSeats);
});

it("reports missing events and rejects invalid event IDs", async () => {
  const path = `/api/events/${randomUUID()}`;
  expect((await as("ADMIN", "put", path).send({ name: "Updated" })).status).toBe(404);
  expect((await as("ADMIN", "delete", path)).status).toBe(404);
  expect((await as("ADMIN", "post", `${path}/add-seats`).send({ seats: 1 })).status).toBe(404);
  expect((await as("ADMIN", "delete", "/api/events/not-an-id")).status).toBe(400);
});

it("seeds an administrator idempotently and leaves a regular account unchanged", async () => {
  const { seedAdministrator } = await import("../../src/modules/auth/admin-seed.js");
  const email = `admin-seed-${randomUUID()}@example.com`;
  const admin = await seedAdministrator(database, { email, password: "admin fixture password" });
  userIds.push(admin.id);
  expect(admin.role).toBe("ADMIN");
  const repeat = await seedAdministrator(database, { email, password: "unused new password" });
  expect(repeat.id).toBe(admin.id);

  const regular = await database.user.findUniqueOrThrow({ where: { id: userIds[1] } });
  await expect(seedAdministrator(database, { email: regular.email, password: "cannot promote user" })).rejects.toThrow();
  expect((await database.user.findUniqueOrThrow({ where: { id: regular.id } })).role).toBe("USER");
});

import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { eventFixtures } from "./event-fixtures.js";

const { api, as, createEvent, database, userIds } = eventFixtures({ secondUser: true });

function eventPath(id: string) {
  return `/api/events/${id}/book`;
}

function cancelPath(id: string) {
  return `/api/bookings/${id}/cancel`;
}

it("replays a booking with its original price after inventory sells out and the event starts", async () => {
  const event = await createEvent({ availableSeats: 2, ticketPricePaise: 2500 });
  const key = randomUUID();
  const submit = () => as("USER", "post", eventPath(event.id)).set("Idempotency-Key", key).send({ tickets: 2 });
  const first = await submit();
  expect(first.status).toBe(201);
  await database.event.update({ where: { id: event.id }, data: { startsAt: new Date(), ticketPricePaise: 5000 } });
  const retry = await submit();
  expect(retry.status).toBe(201);
  expect(retry.body).toMatchObject({ id: first.body.id, totalPricePaise: "5000", ticketCount: 2 });
  expect(retry.body).not.toHaveProperty("idempotencyKey");
  expect(await database.booking.count({ where: { eventId: event.id } })).toBe(1);
});

it("scopes keys to the user, rejects different quantities, and lets users intentionally book again", async () => {
  const event = await createEvent({ availableSeats: 5 });
  const key = randomUUID();
  const submit = (user: "USER" | "OTHER", attempt: string, tickets = 1) =>
    as(user, "post", eventPath(event.id)).set("Idempotency-Key", attempt).send({ tickets });
  const first = await submit("USER", key);
  expect(first.status).toBe(201);
  const invalidReplay = await submit("USER", key, 2);
  expect(invalidReplay.status).toBe(409);
  expect(invalidReplay.body.code).toBe("IDEMPOTENCY_KEY_REUSED");
  const intentional = await submit("USER", randomUUID());
  const otherUser = await submit("OTHER", key);
  expect([intentional.status, otherUser.status]).toEqual([201, 201]);
  expect(new Set([first.body.id, intentional.body.id, otherUser.body.id]).size).toBe(3);
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(2);
});

it("replays a cancelled booking without booking the restored seat again", async () => {
  const event = await createEvent({ availableSeats: 1 });
  const key = randomUUID();
  const submit = () => as("USER", "post", eventPath(event.id)).set("Idempotency-Key", key).send({ tickets: 1 });
  const first = await submit();
  expect(first.status).toBe(201);
  expect((await as("USER", "post", cancelPath(first.body.id))).status).toBe(200);
  const retry = await submit();
  expect(retry.status).toBe(201);
  expect(retry.body).toMatchObject({ id: first.body.id, status: "CANCELLED" });
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(1);
});

it("rejects a malformed idempotency key without booking seats", async () => {
  const event = await createEvent({ availableSeats: 1 });
  const response = await as("USER", "post", eventPath(event.id))
    .set("Idempotency-Key", "invalid-key").send({ tickets: 1 });
  expect(response.status).toBe(400);
  expect(response.body.code).toBe("VALIDATION_ERROR");
  expect(await database.booking.count({ where: { eventId: event.id } })).toBe(0);
});

it("protects bookings and history and requires CSRF on booking and cancellation", async () => {
  const id = randomUUID();
  expect((await api.post(eventPath(id)).send({ tickets: 1 })).status).toBe(401);
  expect((await api.get("/api/bookings/me")).status).toBe(401);
  expect((await api.post(cancelPath(id))).status).toBe(401);
  for (const path of [eventPath(id), cancelPath(id)]) {
    const response = await as("USER", "post", path, false).send({ tickets: 1 });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("INVALID_CSRF_TOKEN");
  }
});

it("records a confirmed booking for the signed-in user and removes exactly the requested seats", async () => {
  const event = await createEvent({ availableSeats: 5, ticketPricePaise: 2450 });
  const before = Date.now();
  const response = await as("USER", "post", eventPath(event.id)).send({ tickets: 2 });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({
    userId: userIds[1], eventId: event.id, ticketCount: 2, totalPricePaise: "4900", status: "CONFIRMED",
  });
  const booking = await database.booking.findUniqueOrThrow({ where: { id: response.body.id } });
  expect(booking).toMatchObject({
    userId: userIds[1], eventId: event.id, ticketCount: 2, totalPricePaise: 4900n, status: "CONFIRMED",
  });
  expect(booking.createdAt.getTime()).toBeGreaterThanOrEqual(before);
  expect(booking.createdAt.getTime()).toBeLessThanOrEqual(Date.now());
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(3);
});

it.each([
  ["missing", {}],
  ["zero", { tickets: 0 }],
  ["negative", { tickets: -1 }],
  ["fractional", { tickets: 1.5 }],
  ["string", { tickets: "1" }],
  ["caller-supplied user", { tickets: 1, userId: randomUUID() }],
] as const)("rejects a %s ticket request without changing inventory", async (_label, input) => {
  const event = await createEvent({ availableSeats: 3 });
  const response = await as("USER", "post", eventPath(event.id)).send(input);
  expect(response.status).toBe(400);
  expect(response.body.code).toBe("VALIDATION_ERROR");
  expect(await database.booking.count({ where: { eventId: event.id } })).toBe(0);
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(3);
});

it.each([0, 2])("rejects a request for three tickets when %i seats are available", async (availableSeats) => {
  const event = await createEvent({ availableSeats });
  const response = await as("USER", "post", eventPath(event.id)).send({ tickets: 3 });
  expect(response.status).toBe(409);
  expect(response.body.code).toBe("INSUFFICIENT_SEATS");
  expect(await database.booking.count({ where: { eventId: event.id } })).toBe(0);
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(availableSeats);
});

it.each([-1000, 0])("rejects booking when the event starts %i milliseconds from now", async (offset) => {
  const now = Date.now();
  const event = await createEvent({ startsAt: new Date(now + offset).toISOString(), availableSeats: 3 });
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(now);
    const response = await as("USER", "post", eventPath(event.id)).send({ tickets: 1 });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("EVENT_ALREADY_STARTED");
  } finally {
    vi.useRealTimers();
  }
  expect(await database.booking.count({ where: { eventId: event.id } })).toBe(0);
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(3);
});

it("reports invalid IDs and missing events or bookings", async () => {
  for (const path of [eventPath("not-an-id"), cancelPath("not-an-id")]) {
    expect((await as("USER", "post", path).send({ tickets: 1 })).status).toBe(400);
  }
  expect((await as("USER", "post", eventPath(randomUUID())).send({ tickets: 1 })).status).toBe(404);
  expect((await as("USER", "post", cancelPath(randomUUID()))).status).toBe(404);
});

it("keeps historic totals after price changes and returns only the caller's bookings, newest first", async () => {
  const event = await createEvent({ ticketPricePaise: 1200, availableSeats: 5 });
  const first = await as("USER", "post", eventPath(event.id)).send({ tickets: 2 });
  expect(first.status).toBe(201);
  await database.booking.update({ where: { id: first.body.id }, data: { createdAt: new Date(Date.now() - 1000) } });

  const edited = await as("ADMIN", "put", `/api/events/${event.id}`).send({ ticketPricePaise: 1700 });
  expect(edited.status).toBe(200);
  const second = await as("USER", "post", eventPath(event.id)).send({ tickets: 1 });
  const other = await as("OTHER", "post", eventPath(event.id)).send({ tickets: 1 });
  expect(second.status).toBe(201);
  expect(other.status).toBe(201);

  const history = await as("USER", "get", "/api/bookings/me");
  expect(history.status).toBe(200);
  const myEventBookings = (history.body as { eventId: string }[]).filter(({ eventId }) => eventId === event.id);
  expect(myEventBookings).toMatchObject([
    { id: second.body.id, totalPricePaise: "1700", event: { name: event.name } },
    { id: first.body.id, totalPricePaise: "2400", event: { name: event.name } },
  ]);
  const otherHistory = await as("OTHER", "get", "/api/bookings/me");
  expect(otherHistory.status).toBe(200);
  expect(otherHistory.body).toContainEqual(expect.objectContaining({ id: other.body.id }));
  expect(otherHistory.body).not.toContainEqual(expect.objectContaining({ id: first.body.id }));
});

it("returns an exact paise total even above JavaScript's safe integer range", async () => {
  const event = await createEvent({ ticketPricePaise: 2_147_483_647, availableSeats: 2_147_483_647 });
  const response = await as("USER", "post", eventPath(event.id)).send({ tickets: 2_147_483_647 });
  expect(response.status).toBe(201);
  expect(response.body.totalPricePaise).toBe((2_147_483_647n ** 2n).toString());
});

it("returns not found to anyone other than the booking owner, including an admin", async () => {
  const event = await createEvent({ availableSeats: 3 });
  const booking = await as("USER", "post", eventPath(event.id)).send({ tickets: 2 });
  expect(booking.status).toBe(201);

  for (const actor of ["OTHER", "ADMIN"] as const) {
    const response = await as(actor, "post", cancelPath(booking.body.id));
    expect(response.status).toBe(404);
    expect(response.body.code).toBe("BOOKING_NOT_FOUND");
  }
  expect((await database.booking.findUniqueOrThrow({ where: { id: booking.body.id } })).status).toBe("CONFIRMED");
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(1);
});

it("prevents cancellation at the event start instant", async () => {
  const startsAt = new Date(Date.now() + 60_000);
  const event = await createEvent({ startsAt: startsAt.toISOString(), availableSeats: 3 });
  const booking = await as("USER", "post", eventPath(event.id)).send({ tickets: 2 });
  expect(booking.status).toBe(201);
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(startsAt);
    const response = await as("USER", "post", cancelPath(booking.body.id));
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("EVENT_ALREADY_STARTED");
  } finally {
    vi.useRealTimers();
  }
  expect((await database.booking.findUniqueOrThrow({ where: { id: booking.body.id } })).status).toBe("CONFIRMED");
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(1);
});

it("cancels once, restores exactly the booked seats, and retains history", async () => {
  const event = await createEvent({ availableSeats: 3 });
  const booking = await as("USER", "post", eventPath(event.id)).send({ tickets: 2 });
  expect(booking.status).toBe(201);

  const cancelled = await as("USER", "post", cancelPath(booking.body.id));
  expect(cancelled.status).toBe(200);
  expect(cancelled.body).toMatchObject({ id: booking.body.id, status: "CANCELLED", ticketCount: 2 });
  const repeated = await as("USER", "post", cancelPath(booking.body.id));
  expect(repeated.status).toBe(409);
  expect(repeated.body.code).toBe("BOOKING_ALREADY_CANCELLED");
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(3);

  const history = await as("USER", "get", "/api/bookings/me");
  expect(history.status).toBe(200);
  expect(history.body).toContainEqual(expect.objectContaining({ id: booking.body.id, status: "CANCELLED" }));
});

it("reserves inventory headroom for outstanding bookings during admin seat additions", async () => {
  const event = await createEvent({ availableSeats: 2_147_483_647 });
  const booking = await as("USER", "post", eventPath(event.id)).send({ tickets: 1 });
  expect(booking.status).toBe(201);
  const addition = await as("ADMIN", "post", `/api/events/${event.id}/add-seats`).send({ seats: 1 });
  expect(addition.status).toBe(409);
  expect(addition.body.code).toBe("SEAT_LIMIT_EXCEEDED");
  expect((await as("USER", "post", cancelPath(booking.body.id))).status).toBe(200);
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(2_147_483_647);
});

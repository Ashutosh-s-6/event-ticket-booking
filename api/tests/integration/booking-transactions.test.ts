import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { Response, Test } from "supertest";
import { expect, it, vi } from "vitest";
import { connectTestDatabase } from "../test-database.js";
import { eventFixtures } from "./event-fixtures.js";

const { as, createEvent, database, userIds } = eventFixtures({ secondUser: true });
const bookPath = (id: string) => `/api/events/${id}/book`;
const cancelPath = (id: string) => `/api/bookings/${id}/cancel`;

async function raceForEventLock(eventIds: string | string[], first: Test, second: Test) {
  const holder = await connectTestDatabase();
  let observer: Awaited<ReturnType<typeof connectTestDatabase>> | undefined;
  let settledRequests: Promise<PromiseSettledResult<Response>[]> | undefined;
  let completedStatus: number | undefined;

  try {
    observer = await connectTestDatabase();
    await holder.query("BEGIN");
    await holder.query('SELECT "id" FROM "events" WHERE "id" = ANY($1::uuid[]) ORDER BY "id" FOR UPDATE',
      [Array.isArray(eventIds) ? eventIds : [eventIds]]);
    const requests = [first, second].map((request) => Promise.resolve(request).then((response) => {
      completedStatus = response.status;
      return response;
    }));
    settledRequests = Promise.allSettled(requests);

    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && completedStatus === undefined) {
      const { rows: [activity] } = await observer.query<{ waiting: number }>(`
        SELECT count(*)::integer AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'
          AND query LIKE '%FOR UPDATE%' AND query LIKE '%"events"%'
      `);
      if (activity.waiting === 2) {
        await holder.query("COMMIT");
        return await Promise.all(requests);
      }
      await delay(20);
    }
    throw new Error(`Expected both requests to wait for the event lock. Response status: ${completedStatus ?? "pending"}.`);
  } finally {
    await Promise.allSettled([holder.end(), observer?.end()]);
    await settledRequests;
  }
}

it("replays parallel submissions for the same key without decrementing the last seat twice", async () => {
  const event = await createEvent({ availableSeats: 1 });
  const key = randomUUID();
  const submit = () => as("USER", "post", bookPath(event.id)).set("Idempotency-Key", key).send({ tickets: 1 });
  const results = await raceForEventLock(event.id, submit(), submit());
  expect(results.map(({ status }) => status)).toEqual([201, 201]);
  expect(results[0].body.id).toBe(results[1].body.id);
  expect(await database.booking.count({ where: { eventId: event.id } })).toBe(1);
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(0);
});

it("enforces one booking per user and key even when concurrent requests lock different events", async () => {
  const events = await Promise.all([createEvent({ availableSeats: 1 }), createEvent({ availableSeats: 1 })]);
  const ids = events.map(({ id }) => id);
  const key = randomUUID();
  const submit = (id: string) => as("USER", "post", bookPath(id)).set("Idempotency-Key", key).send({ tickets: 1 });
  const results = await raceForEventLock(ids, submit(ids[0]), submit(ids[1]));
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(results.find(({ status }) => status === 409)?.body.code).toBe("IDEMPOTENCY_KEY_REUSED");
  const seats = await database.event.findMany({ where: { id: { in: ids } }, select: { availableSeats: true } });
  expect(seats.map(({ availableSeats }) => availableSeats).sort()).toEqual([0, 1]);
  expect(await database.booking.count({ where: { eventId: { in: ids } } })).toBe(1);
});

it("lets exactly one of two users book the last seat under real PostgreSQL contention", async () => {
  const event = await createEvent({ availableSeats: 1 });
  const results = await raceForEventLock(
    event.id,
    as("USER", "post", bookPath(event.id)).send({ tickets: 1 }),
    as("OTHER", "post", bookPath(event.id)).send({ tickets: 1 }),
  );

  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(results.find(({ status }) => status === 409)?.body.code).toBe("INSUFFICIENT_SEATS");
  const bookings = await database.booking.findMany({ where: { eventId: event.id } });
  expect(bookings).toHaveLength(1);
  expect(bookings[0]).toMatchObject({
    status: "CONFIRMED", userId: userIds[results[0].status === 201 ? 1 : 2],
  });
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(0);
});

it("restores seats once when two cancellation requests contend for the same booking", async () => {
  const event = await createEvent({ availableSeats: 3 });
  const booking = await as("USER", "post", bookPath(event.id)).send({ tickets: 2 });
  expect(booking.status).toBe(201);
  const path = cancelPath(booking.body.id);
  const results = await raceForEventLock(event.id, as("USER", "post", path), as("USER", "post", path));

  expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(results.find(({ status }) => status === 409)?.body.code).toBe("BOOKING_ALREADY_CANCELLED");
  expect((await database.booking.findUniqueOrThrow({ where: { id: booking.body.id } })).status).toBe("CANCELLED");
  expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(3);
});

it("rolls back the seat decrement when PostgreSQL rejects the subsequent booking insert", async () => {
  const event = await createEvent({ name: "Booking rollback fixture", availableSeats: 5 });
  await database.$executeRaw`
    CREATE FUNCTION test_reject_booking_insert() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM events WHERE id = NEW.event_id AND name = 'Booking rollback fixture' AND available_seats = 3
      ) THEN
        RAISE EXCEPTION 'test booking insert failure after decrement';
      END IF;
      RETURN NEW;
    END;
    $$
  `;
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await database.$executeRaw`
      CREATE TRIGGER test_reject_booking_insert BEFORE INSERT ON bookings
      FOR EACH ROW EXECUTE FUNCTION test_reject_booking_insert()
    `;
    const response = await as("USER", "post", bookPath(event.id)).send({ tickets: 2 });
    expect(response.status).toBe(500);
    expect(response.body.code).toBe("INTERNAL_ERROR");
    expect(await database.booking.count({ where: { eventId: event.id } })).toBe(0);
    expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(5);
  } finally {
    log.mockRestore();
    await database.$executeRaw`DROP TRIGGER IF EXISTS test_reject_booking_insert ON bookings`;
    await database.$executeRaw`DROP FUNCTION IF EXISTS test_reject_booking_insert()`;
  }
});

it("rolls back cancellation when PostgreSQL rejects the subsequent seat restoration", async () => {
  const event = await createEvent({ name: "Cancellation rollback fixture", availableSeats: 2 });
  const booking = await as("USER", "post", bookPath(event.id)).send({ tickets: 2 });
  expect(booking.status).toBe(201);
  await database.$executeRaw`
    CREATE FUNCTION test_reject_seat_restoration() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.name = 'Cancellation rollback fixture' AND OLD.available_seats = 0 AND NEW.available_seats = 2
         AND EXISTS (SELECT 1 FROM bookings WHERE event_id = NEW.id AND status = 'CANCELLED') THEN
        RAISE EXCEPTION 'test restoration failure after cancellation';
      END IF;
      RETURN NEW;
    END;
    $$
  `;
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await database.$executeRaw`
      CREATE TRIGGER test_reject_seat_restoration BEFORE UPDATE OF available_seats ON events
      FOR EACH ROW EXECUTE FUNCTION test_reject_seat_restoration()
    `;
    const response = await as("USER", "post", cancelPath(booking.body.id));
    expect(response.status).toBe(500);
    expect(response.body.code).toBe("INTERNAL_ERROR");
    expect((await database.booking.findUniqueOrThrow({ where: { id: booking.body.id } })).status).toBe("CONFIRMED");
    expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(0);
  } finally {
    log.mockRestore();
    await database.$executeRaw`DROP TRIGGER IF EXISTS test_reject_seat_restoration ON events`;
    await database.$executeRaw`DROP FUNCTION IF EXISTS test_reject_seat_restoration()`;
  }
});

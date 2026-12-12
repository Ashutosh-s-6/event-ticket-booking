import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { eventFixtures } from "./event-fixtures.js";

const { api, as, createEvent } = eventFixtures();
const oneDay = 86_400_000;

function calendarDate(daysAhead: number) {
  return new Date(Date.now() + daysAhead * oneDay).toISOString().slice(0, 10);
}

it("requires authentication for both event discovery routes", async () => {
  expect((await api.get("/api/events")).status).toBe(401);
  expect((await api.get("/api/events/search")).status).toBe(401);
});

it("lists upcoming events in start order, including free and sold-out events", async () => {
  const now = Date.now();
  const [later, exact, past, earlier] = await Promise.all([
    createEvent({ startsAt: new Date(now + 2 * oneDay).toISOString() }),
    createEvent({ startsAt: new Date(now).toISOString() }),
    createEvent({ startsAt: new Date(now - oneDay).toISOString() }),
    createEvent({ startsAt: new Date(now + oneDay).toISOString(), ticketPricePaise: 0, availableSeats: 0 }),
  ]);

  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(now);
    const response = await as("USER", "get", "/api/events");
    expect(response.status).toBe(200);
    const fixtureIds = [later.id, exact.id, past.id, earlier.id];
    const listed = (response.body as { id: string }[]).filter(({ id }) => fixtureIds.includes(id));
    expect(listed.map(({ id }) => id)).toEqual([earlier.id, later.id]);
    expect(listed[0]).toMatchObject({ ticketPricePaise: 0, availableSeats: 0 });
  } finally {
    vi.useRealTimers();
  }
});

it("combines all filters, compares text case-insensitively, and includes price boundaries", async () => {
  const tag = randomUUID();
  const day = calendarDate(5);
  const event = {
    name: `Concert ${tag}`,
    venue: `Venue ${tag}`,
    startsAt: `${day}T10:00:00+05:30`,
    ticketPricePaise: 900,
  };
  const [low, high] = await Promise.all([
    createEvent(event),
    createEvent({ ...event, startsAt: `${day}T11:00:00+05:30`, ticketPricePaise: 1000 }),
    createEvent({ ...event, name: "Different name" }),
    createEvent({ ...event, venue: "Different venue" }),
    createEvent({ ...event, category: "SPORTS" }),
    createEvent({ ...event, startsAt: `${calendarDate(4)}T10:00:00+05:30` }),
    createEvent({ ...event, startsAt: `${calendarDate(6)}T10:00:00+05:30` }),
    createEvent({ ...event, ticketPricePaise: 899 }),
    createEvent({ ...event, ticketPricePaise: 1001 }),
  ]);

  const response = await as("USER", "get", "/api/events/search").query({
    name: `  cOnCeRt ${tag.toUpperCase()}  `,
    venue: `vEnUe ${tag}`,
    category: "cOnCeRt",
    startDate: day,
    endDate: day,
    minPricePaise: 900,
    maxPricePaise: 1000,
  });
  expect(response.status).toBe(200);
  expect((response.body as { id: string }[]).map(({ id }) => id)).toEqual([low.id, high.id]);
});

it("treats the date filter as a full IST calendar day", async () => {
  const tag = randomUUID();
  const day = calendarDate(5);
  const nextDay = calendarDate(6);
  const previousDay = calendarDate(4);
  const [early, late] = await Promise.all([
    createEvent({ name: tag, startsAt: `${day}T00:00:00+05:30` }),
    createEvent({ name: tag, startsAt: `${day}T23:59:59.999+05:30` }),
    createEvent({ name: tag, startsAt: `${previousDay}T23:59:59.999+05:30` }),
    createEvent({ name: tag, startsAt: `${nextDay}T00:00:00+05:30` }),
  ]);
  const response = await as("USER", "get", "/api/events/search").query({
    name: tag, startDate: day, endDate: day,
  });
  expect(response.status).toBe(200);
  expect((response.body as { id: string }[]).map(({ id }) => id)).toEqual([early.id, late.id]);
});

it("keeps searches upcoming and treats text filter characters literally", async () => {
  const tag = randomUUID();
  const [matched] = await Promise.all([
    createEvent({ name: `Event %_${tag}` }),
    createEvent({ name: `Event XX${tag}` }),
    createEvent({ name: `Event %_${tag}`, startsAt: new Date(Date.now() - oneDay).toISOString() }),
  ]);
  const response = await as("USER", "get", "/api/events/search").query({ name: `%_${tag}` });
  expect(response.status).toBe(200);
  expect((response.body as { id: string }[]).map(({ id }) => id)).toEqual([matched.id]);
});

it("supports a maximum price of zero without requiring other filters", async () => {
  const [free, paid] = await Promise.all([
    createEvent({ ticketPricePaise: 0 }),
    createEvent({ ticketPricePaise: 1 }),
  ]);
  const response = await as("USER", "get", "/api/events/search").query({ maxPricePaise: 0 });
  expect(response.status).toBe(200);
  const ids = (response.body as { id: string }[]).map(({ id }) => id);
  expect(ids).toContain(free.id);
  expect(ids).not.toContain(paid.id);
});

it.each([
  ["invalid category", { category: "unknown" }, "category"],
  ["invalid date", { endDate: "2027-02-30" }, "endDate"],
  ["inverted dates", { startDate: "2027-02-02", endDate: "2027-02-01" }, "endDate"],
  ["negative price", { minPricePaise: "-1" }, "minPricePaise"],
  ["fractional price", { maxPricePaise: "1.5" }, "maxPricePaise"],
  ["inverted prices", { minPricePaise: "100", maxPricePaise: "99" }, "maxPricePaise"],
] as const)("rejects %s with a field error", async (_label, query, field) => {
  const response = await as("USER", "get", "/api/events/search").query(query);
  expect(response.status).toBe(400);
  expect(response.body).toMatchObject({
    code: "VALIDATION_ERROR",
    details: { [field]: expect.any(Array) },
  });
});

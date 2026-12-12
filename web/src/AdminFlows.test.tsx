import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { administrator, customer, json, mockApi, sampleEvent } from "./test-fixtures";

const event = sampleEvent();
const inventory = "/api/events/manage";

beforeEach(() => window.history.replaceState({}, "", "/admin"));
afterEach(() => vi.unstubAllGlobals());

it("guards a direct admin URL for a regular user", async () => {
  const fetch = mockApi((url) => url.pathname === "/api/auth/me" ? json(customer) : json([]));
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Administrator access required" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  expect(fetch.mock.calls.some(([path]) => path === inventory)).toBe(false);
});

it("lists past and upcoming events and filters by venue or code", async () => {
  const past = sampleEvent({ id: "past", name: "Past performance", venue: "Town Hall", code: "ARCH-1", startsAt: "2020-01-01T00:00:00Z" });
  mockApi((url) => url.pathname === "/api/auth/me" ? json(administrator) : json([event, past]));
  const user = userEvent.setup();
  render(<App />);
  expect(await screen.findByText("Past performance")).toBeVisible();
  const query = screen.getByRole("searchbox", { name: "Search inventory" });
  await user.type(query, "arch-1");
  expect(screen.getByText("Past performance")).toBeVisible();
  expect(screen.queryByText(event.name)).not.toBeInTheDocument();
  await user.clear(query);
  await user.type(query, "nothing here");
  expect(screen.getByRole("heading", { name: "No matching events" })).toBeVisible();
});

it("creates an event with IST start time, exact paise, and zero inventory", async () => {
  let events: unknown[] = [];
  const fetch = mockApi((url, init) => {
    if (url.pathname === "/api/auth/me") return json(administrator);
    if (init?.method === "POST") {
      events = [sampleEvent({ ...JSON.parse(String(init.body)), id: "created" })];
      return json(events[0], 201);
    }
    return json(events);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Create event" }));
  const dialog = within(screen.getByRole("dialog", { name: "Create event" }));
  await user.type(dialog.getByLabelText("Event name"), "Open Stage");
  await user.type(dialog.getByLabelText("Event code"), " show-2 ");
  await user.type(dialog.getByLabelText("Venue"), "Studio Hall");
  await user.selectOptions(dialog.getByLabelText("Category"), "THEATRE");
  fireEvent.change(dialog.getByLabelText("Starts at (IST)"), { target: { value: "2027-02-01T19:30" } });
  await user.type(dialog.getByLabelText("Ticket price (INR)"), "500.25");
  await user.type(dialog.getByLabelText("Available seats"), "0");
  await user.click(dialog.getByRole("button", { name: "Create event" }));

  expect(await screen.findByText("Open Stage", { exact: true })).toBeVisible();
  const request = fetch.mock.calls.find(([path]) => path === "/api/events")?.[1];
  expect(JSON.parse(String(request?.body))).toMatchObject({
    name: "Open Stage", code: "SHOW-2", startsAt: "2027-02-01T14:00:00.000Z",
    ticketPricePaise: 50025, availableSeats: 0, category: "THEATRE",
  });
});

it("edits details without changing the untouched start time or seat inventory", async () => {
  let current = event;
  const fetch = mockApi((url, init) => {
    if (url.pathname === "/api/auth/me") return json(administrator);
    if (init?.method === "PUT") { current = { ...current, ...JSON.parse(String(init.body)) }; return json(current); }
    return json([current]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Edit" }));
  const dialog = within(screen.getByRole("dialog", { name: "Edit event" }));
  const name = dialog.getByLabelText("Event name");
  await user.clear(name);
  await user.type(name, "Updated show");
  expect(dialog.queryByLabelText("Available seats")).not.toBeInTheDocument();
  await user.click(dialog.getByRole("button", { name: "Save changes" }));

  expect(await screen.findByText("Updated show", { exact: true })).toBeVisible();
  const request = fetch.mock.calls.find(([, init]) => init?.method === "PUT")?.[1];
  expect(JSON.parse(String(request?.body))).toEqual({ name: "Updated show" });
});

it("adds seats through the inventory endpoint and reflects the new total", async () => {
  let availableSeats = 4;
  const fetch = mockApi((url) => {
    if (url.pathname === "/api/auth/me") return json(administrator);
    if (url.pathname.endsWith("/add-seats")) { availableSeats = 9; return json({ ...event, availableSeats }); }
    return json([{ ...event, availableSeats }]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Add seats" }));
  const dialog = within(screen.getByRole("dialog", { name: "Add seats" }));
  await user.type(dialog.getByLabelText("Seats to add"), "5");
  await user.click(dialog.getByRole("button", { name: "Add seats" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Seats added.");
  const request = fetch.mock.calls.find(([path]) => path.endsWith("/add-seats"))?.[1];
  expect(request?.body).toBe(JSON.stringify({ seats: 5 }));
  const row = await screen.findByRole("row", { name: new RegExp(event.name) });
  expect(within(row).getByText("9", { exact: true })).toBeVisible();
});

it("confirms deletion, presents conflicts, and refreshes the list after success", async () => {
  let deleted = false;
  let attempts = 0;
  mockApi((url, init) => {
    if (url.pathname === "/api/auth/me") return json(administrator);
    if (init?.method === "DELETE") {
      if (++attempts === 1) return json({ message: "An event with booking history cannot be deleted." }, 409);
      deleted = true;
      return new Response(null, { status: 204 });
    }
    return json(deleted ? [] : [event]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Delete" }));
  const dialog = within(screen.getByRole("dialog", { name: "Delete event?" }));
  expect(attempts).toBe(0);
  await user.click(dialog.getByRole("button", { name: "Delete event" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent("An event with booking history cannot be deleted.");
  await user.click(dialog.getByRole("button", { name: "Delete event" }));
  expect(await screen.findByRole("heading", { name: "No events yet" })).toBeVisible();
});

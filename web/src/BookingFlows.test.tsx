import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { customer, json, mockApi, sampleEvent } from "./test-fixtures";

const event = sampleEvent({ availableSeats: 2 });
const booking = {
  id: "booking-1", eventId: event.id, userId: customer.id, ticketCount: 2,
  totalPricePaise: "250000", status: "CONFIRMED", createdAt: new Date().toISOString(), event,
};

beforeEach(() => {
  window.history.replaceState({}, "", "/");
  document.cookie = "event_csrf=booking-test; Path=/";
  sessionStorage.clear();
});
afterEach(() => {
  document.cookie = "event_csrf=; Path=/; Max-Age=0";
  vi.unstubAllGlobals();
});

it("reuses the booking key after an uncertain response and generates a new one for the next purchase", async () => {
  const requests: { key: string | null; body: unknown }[] = [];
  mockApi((url, init) => {
    if (url.pathname === "/api/auth/me") return json(customer);
    if (url.pathname.endsWith("/book")) {
      requests.push({ key: new Headers(init?.headers).get("Idempotency-Key"), body: init?.body });
      if (requests.length === 1) return Promise.reject(new Error("Response interrupted"));
      return json(booking, 201);
    }
    return json([event]);
  });
  const user = userEvent.setup();
  const firstVisit = render(<App />);
  await user.click(await screen.findByRole("button", { name: /^Book tickets/ }));
  await user.click(screen.getByRole("button", { name: "Add one ticket" }));
  await user.click(screen.getByRole("button", { name: "Confirm booking" }));
  expect(await screen.findByRole("alert")).toBeVisible();
  firstVisit.unmount();

  render(<App />);
  await user.click(await screen.findByRole("button", { name: `Retry booking for ${event.name}` }));
  await user.click(screen.getByRole("button", { name: "Retry booking" }));
  await user.click(await screen.findByRole("button", { name: "Done" }));

  await user.click(await screen.findByRole("button", { name: /^Book tickets/ }));
  await user.click(screen.getByRole("button", { name: "Confirm booking" }));
  await screen.findByRole("dialog", { name: "Booking confirmed" });
  expect(requests[0].key).toMatch(/^[\da-f]{8}-[\da-f-]{27}$/i);
  expect(requests[1]).toEqual(requests[0]);
  expect(requests[2].key).toBeTruthy();
  expect(requests[2].key).not.toBe(requests[0].key);
});

it("distinguishes event booking actions and restores focus when the original action disappears", async () => {
  const otherEvent = sampleEvent({ id: "event-2", name: "Evening Show" });
  let booked = false;
  mockApi((url) => {
    if (url.pathname === "/api/auth/me") return json(customer);
    if (url.pathname.endsWith("/book")) { booked = true; return json(booking, 201); }
    return json([{ ...event, availableSeats: booked ? 0 : 2 }, otherEvent]);
  });
  const user = userEvent.setup();
  render(<App />);
  const action = await screen.findByRole("button", { name: `Book tickets for ${event.name}` });
  expect(screen.getByRole("button", { name: "Book tickets for Evening Show" })).toBeVisible();
  action.focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("button", { name: "Confirm booking" }));
  await user.click(await screen.findByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.getByRole("heading", { name: "Upcoming events" })).toHaveFocus());
});

it("confirms the requested quantity, sends CSRF, and refreshes availability", async () => {
  let booked = false;
  const fetch = mockApi((url) => {
    if (url.pathname === "/api/auth/me") return json(customer);
    if (url.pathname.endsWith("/book")) { booked = true; return json(booking, 201); }
    return json([{ ...event, availableSeats: booked ? 0 : 2 }]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: `Book tickets for ${event.name}` }));
  const dialog = screen.getByRole("dialog", { name: "Book tickets" });
  await user.click(within(dialog).getByRole("button", { name: "Add one ticket" }));
  expect(within(dialog).getByText("₹2,500")).toBeVisible();
  await user.click(within(dialog).getByRole("button", { name: "Confirm booking" }));

  const confirmation = await screen.findByRole("dialog", { name: "Booking confirmed" });
  expect(within(confirmation).getByText(/2 tickets/i)).toBeVisible();
  const request = fetch.mock.calls.find(([path]) => path.endsWith("/book"))?.[1];
  expect(request?.body).toBe(JSON.stringify({ tickets: 2 }));
  expect(new Headers(request?.headers).get("X-CSRF-Token")).toBe("booking-test");
  await user.click(within(confirmation).getByRole("button", { name: "Done" }));
  expect(await screen.findByRole("button", { name: `Sold out for ${event.name}` })).toBeDisabled();
});

it("shows a seat conflict without reporting a successful booking", async () => {
  mockApi((url) => {
    if (url.pathname === "/api/auth/me") return json(customer);
    if (url.pathname.endsWith("/book")) return json({ message: "There are not enough seats available." }, 409);
    return json([event]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: `Book tickets for ${event.name}` }));
  await user.click(screen.getByRole("button", { name: "Confirm booking" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("There are not enough seats available.");
  expect(screen.queryByRole("dialog", { name: "Booking confirmed" })).not.toBeInTheDocument();
});

it("disables booking for sold-out and started events", async () => {
  mockApi((url) => url.pathname === "/api/auth/me" ? json(customer) : json([
    { ...event, availableSeats: 0 },
    sampleEvent({ id: "past", name: "Evening Show", startsAt: new Date(Date.now() - 1000).toISOString() }),
  ]));
  render(<App />);
  expect(await screen.findByRole("button", { name: `Sold out for ${event.name}` })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Event started for Evening Show" })).toBeDisabled();
});

it("confirms cancellation and refreshes booking history", async () => {
  window.history.replaceState({}, "", "/bookings");
  let cancelled = false;
  const fetch = mockApi((url) => {
    if (url.pathname === "/api/auth/me") return json(customer);
    if (url.pathname.endsWith("/cancel")) { cancelled = true; return json({ ...booking, status: "CANCELLED" }); }
    if (url.pathname === "/api/bookings/me") return json([{ ...booking, status: cancelled ? "CANCELLED" : "CONFIRMED" }]);
    return json([]);
  });
  const user = userEvent.setup();
  render(<App />);
  expect(await screen.findByRole("heading", { name: event.name })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Cancel booking" }));
  const dialog = screen.getByRole("dialog", { name: "Cancel booking?" });
  await user.click(within(dialog).getByRole("button", { name: "Keep booking" }));
  expect(fetch.mock.calls.some(([path]) => path.endsWith("/cancel"))).toBe(false);

  await user.click(screen.getByRole("button", { name: "Cancel booking" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Confirm cancellation" }));
  expect(await screen.findByText("Cancelled", { exact: true })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Booking cancelled.");
  expect(screen.queryByRole("button", { name: "Cancel booking" })).not.toBeInTheDocument();
});

it("shows a helpful empty booking history and a link back to discovery", async () => {
  window.history.replaceState({}, "", "/bookings");
  mockApi((url) => url.pathname === "/api/auth/me" ? json(customer) : json([]));
  render(<App />);
  expect(await screen.findByRole("heading", { name: "No bookings yet" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Browse events" })).toHaveAttribute("href", "/");
});

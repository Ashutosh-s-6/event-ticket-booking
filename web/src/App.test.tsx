import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { administrator, customer, json, mockApi, sampleEvent } from "./test-fixtures";

beforeEach(() => window.history.replaceState({}, "", "/"));
afterEach(() => vi.unstubAllGlobals());

it("restores the cookie session and loads the marketplace without exposing admin navigation", async () => {
  mockApi((url) => url.pathname === "/api/auth/me" ? json(customer) : json([sampleEvent()]));
  render(<App />);
  expect(screen.getByRole("status")).toHaveTextContent(/checking your session/i);
  expect(await screen.findByRole("heading", { name: "Indie Night Live" })).toBeVisible();
  expect(screen.getByRole("link", { name: "My Bookings" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
});

it("signs in through the API and offers administrator navigation", async () => {
  const fetch = mockApi((url) => {
    if (url.pathname === "/api/auth/me") return json({}, 401);
    if (url.pathname === "/api/auth/login") return json(administrator);
    return json([sampleEvent()]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByLabelText("Email"), "admin@example.com");
  await user.type(screen.getByLabelText("Password", { exact: true }), "my long password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));

  expect(await screen.findByRole("link", { name: "Admin" })).toBeVisible();
  expect(fetch).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({
    method: "POST",
    credentials: "same-origin",
    body: JSON.stringify({ email: "admin@example.com", password: "my long password" }),
  }));
});

it("registers an account and returns to sign-in with a confirmation", async () => {
  window.history.replaceState({}, "", "/register");
  const fetch = mockApi((url) => url.pathname === "/api/auth/register" ? json(customer, 201) : json({}, 401));
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByLabelText("Email"), "member@example.com");
  await user.type(screen.getByLabelText("Password", { exact: true }), "my long password");
  await user.click(screen.getByRole("button", { name: "Create account" }));

  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent(/account created/i);
  expect(fetch).toHaveBeenCalledWith("/api/auth/register", expect.objectContaining({ method: "POST" }));
});

it("combines search, category, and advanced filters with exact INR-to-paise conversion", async () => {
  let filters: URLSearchParams | undefined;
  mockApi((url) => {
    if (url.pathname === "/api/auth/me") return json(customer);
    if (url.pathname === "/api/events/search") filters = url.searchParams;
    return json([sampleEvent()]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByRole("searchbox", { name: "Search events" }), "Indie");
  await user.click(screen.getByRole("button", { name: "Search" }));
  await user.click(screen.getByRole("button", { name: "Concerts" }));
  await user.click(screen.getByRole("button", { name: /filters/i }));
  const dialog = screen.getByRole("dialog", { name: "Filter events" });
  await user.type(screen.getByLabelText("Venue"), "Foundry");
  await user.type(screen.getByLabelText("Maximum price"), "1250.50");
  await user.click(screen.getByRole("button", { name: "Apply filters" }));

  expect(dialog).not.toBeInTheDocument();
  expect(Object.fromEntries(filters ?? [])).toEqual({
    name: "Indie", venue: "Foundry", category: "CONCERT", maxPricePaise: "125050",
  });
});

it("shows a recoverable loading error and an empty state after retrying", async () => {
  let attempts = 0;
  mockApi((url) => {
    if (url.pathname === "/api/auth/me") return json(customer);
    return ++attempts === 1 ? json({ message: "Could not load events." }, 503) : json([]);
  });
  const user = userEvent.setup();
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load events.");
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "No upcoming events" })).toBeVisible();
});

it("makes every category available inside the responsive filter dialog", async () => {
  const fetch = mockApi((url) => url.pathname === "/api/auth/me" ? json(customer) : json([]));
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: /filters/i }));
  await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "THEATRE");
  await user.click(screen.getByRole("button", { name: "Apply filters" }));

  expect(screen.getByRole("button", { name: "Theatre" })).toHaveAttribute("aria-pressed", "true");
  expect(fetch.mock.calls.some(([path]) => path === "/api/events/search?category=THEATRE")).toBe(true);
});

it("signs out through the API and returns to the sign-in screen", async () => {
  const fetch = mockApi((url) => {
    if (url.pathname === "/api/auth/me") return json(customer);
    if (url.pathname === "/api/auth/logout") return new Response(null, { status: 204 });
    return json([]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Account menu" }));
  await user.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(fetch).toHaveBeenCalledWith("/api/auth/logout", expect.objectContaining({ method: "POST" }));
});

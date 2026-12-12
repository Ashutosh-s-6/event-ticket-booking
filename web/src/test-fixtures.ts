import { vi } from "vitest";

export const customer = { id: "user-1", email: "member@example.com", role: "USER" };
export const administrator = { ...customer, email: "admin@example.com", role: "ADMIN" };

export function sampleEvent(overrides = {}) {
  return {
    id: "event-1",
    code: "SHOW-1",
    name: "Indie Night Live",
    venue: "The Foundry, Bengaluru",
    category: "CONCERT",
    startsAt: new Date(Date.now() + 86_400_000).toISOString(),
    ticketPricePaise: 125000,
    availableSeats: 4,
    ...overrides,
  };
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

export function mockApi(handler: (url: URL, init?: RequestInit) => Response | Promise<Response>) {
  const fetch = vi.fn((path: string, init?: RequestInit) =>
    Promise.resolve(handler(new URL(path, window.location.origin), init)));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

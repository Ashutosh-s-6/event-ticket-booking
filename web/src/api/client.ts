export const sessionExpired = "weekend:session-expired";

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly details?: Record<string, string[]>) {
    super(message);
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  idempotencyKey?: string;
};

export async function api<T>(path: string, { method = "GET", body, signal, idempotencyKey }: RequestOptions = {}) {
  const headers = new Headers({ Accept: "application/json" });
  if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (method !== "GET") {
    const csrf = document.cookie.split("; ").find((cookie) => cookie.startsWith("event_csrf="));
    if (csrf) headers.set("X-CSRF-Token", csrf.slice("event_csrf=".length));
  }

  const response = await fetch(path, {
    method, signal, headers, credentials: "same-origin",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    if (response.status === 401 && !["/api/auth/login", "/api/auth/me"].includes(path)) {
      window.dispatchEvent(new Event(sessionExpired));
    }
    throw new ApiError(
      response.status,
      typeof problem?.message === "string" ? problem.message : "Something went wrong. Please try again.",
      problem?.details,
    );
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : "Could not reach the server. Please try again.";
}

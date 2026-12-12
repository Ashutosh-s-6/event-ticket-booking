export type BookingAttempt = { key: string; tickets: number };

const memory = new Map<string, BookingAttempt>();

export function attemptStorageKey(userId: string, eventId: string) {
  return `weekend:booking:${userId}:${eventId}`;
}

export function readBookingAttempt(storageKey: string): BookingAttempt | undefined {
  if (memory.has(storageKey)) return memory.get(storageKey);
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return;
    const value = JSON.parse(raw);
    if (typeof value?.key === "string" && Number.isInteger(value.tickets) && value.tickets > 0) return value;
  } catch {
    return;
  }
}

export function saveBookingAttempt(storageKey: string, attempt?: BookingAttempt) {
  try {
    if (attempt) sessionStorage.setItem(storageKey, JSON.stringify(attempt));
    else sessionStorage.removeItem(storageKey);
    memory.delete(storageKey);
  } catch {
    if (attempt) memory.set(storageKey, attempt);
    else memory.delete(storageKey);
  }
}

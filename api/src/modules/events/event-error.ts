type EventErrorCode =
  | "EVENT_NOT_FOUND"
  | "EVENT_CODE_ALREADY_EXISTS"
  | "EVENT_HAS_BOOKINGS"
  | "EVENT_HAS_CONFIRMED_BOOKINGS"
  | "SEAT_LIMIT_EXCEEDED";

export class EventError extends Error {
  constructor(readonly code: EventErrorCode, message: string) {
    super(message);
  }
}

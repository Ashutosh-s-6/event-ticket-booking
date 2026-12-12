type BookingErrorCode =
  | "EVENT_NOT_FOUND"
  | "EVENT_ALREADY_STARTED"
  | "INSUFFICIENT_SEATS"
  | "IDEMPOTENCY_KEY_REUSED"
  | "BOOKING_NOT_FOUND"
  | "BOOKING_ALREADY_CANCELLED"
  | "SEAT_LIMIT_EXCEEDED";

export class BookingError extends Error {
  constructor(readonly code: BookingErrorCode, message: string) {
    super(message);
  }
}

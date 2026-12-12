import { eventTransactionOptions, lockEvent } from "../../db/event-lock.js";
import { maxPostgresInteger } from "../../db/postgres.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { BookingError } from "./booking-error.js";

const bookingDetails = {
  id: true,
  userId: true,
  eventId: true,
  ticketCount: true,
  totalPricePaise: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  event: { select: { id: true, code: true, name: true, venue: true, startsAt: true } },
} satisfies Prisma.BookingSelect;

function requireUpcomingEvent(startsAt: Date) {
  if (startsAt.getTime() <= Date.now()) {
    throw new BookingError("EVENT_ALREADY_STARTED", "The event has already started.");
  }
}

export async function bookTickets(
  database: PrismaClient, userId: string, eventId: string, ticketCount: number, idempotencyKey?: string,
) {
  async function findReplay(client: Prisma.TransactionClient) {
    if (!idempotencyKey) return;
    const booking = await client.booking.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey } },
      select: bookingDetails,
    });
    if (booking && (booking.eventId !== eventId || booking.ticketCount !== ticketCount)) {
      throw new BookingError("IDEMPOTENCY_KEY_REUSED", "This booking key was already used for a different request.");
    }
    return booking;
  }

  try {
    return await database.$transaction(async (transaction) => {
      const event = await lockEvent(transaction, eventId);
      const replay = await findReplay(transaction);
      if (replay) return replay;
      if (!event) throw new BookingError("EVENT_NOT_FOUND", "Event not found.");
      requireUpcomingEvent(event.startsAt);
      if (ticketCount > event.availableSeats) {
        throw new BookingError("INSUFFICIENT_SEATS", "There are not enough seats available.");
      }

      await transaction.event.update({
        where: { id: eventId },
        data: { availableSeats: { decrement: ticketCount } },
      });
      return transaction.booking.create({
        data: {
          userId,
          eventId,
          ticketCount,
          ...(idempotencyKey && { idempotencyKey }),
          totalPricePaise: BigInt(event.ticketPricePaise) * BigInt(ticketCount),
        },
        select: bookingDetails,
      });
    }, eventTransactionOptions);
  } catch (error) {
    // Different events can race on a key without sharing an event lock. The losing transaction has rolled back.
    if (idempotencyKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const replay = await findReplay(database);
      if (replay) return replay;
    }
    throw error;
  }
}

export function listUserBookings(database: PrismaClient, userId: string) {
  return database.booking.findMany({
    where: { userId },
    select: bookingDetails,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
}

export function cancelBooking(database: PrismaClient, userId: string, bookingId: string) {
  return database.$transaction(async (transaction) => {
    // Read the event ID without locking the booking. All writes take the event lock first.
    const booking = await transaction.booking.findFirst({
      where: { id: bookingId, userId },
      select: { eventId: true, ticketCount: true },
    });
    if (!booking) throw new BookingError("BOOKING_NOT_FOUND", "Booking not found.");

    const event = await lockEvent(transaction, booking.eventId);
    if (!event) throw new BookingError("BOOKING_NOT_FOUND", "Booking not found.");
    requireUpcomingEvent(event.startsAt);

    const [cancelled] = await transaction.booking.updateManyAndReturn({
      where: { id: bookingId, userId, status: "CONFIRMED" },
      data: { status: "CANCELLED" },
      select: bookingDetails,
    });
    if (!cancelled) throw new BookingError("BOOKING_ALREADY_CANCELLED", "This booking has already been cancelled.");

    if (event.availableSeats + booking.ticketCount > maxPostgresInteger) {
      throw new BookingError("SEAT_LIMIT_EXCEEDED", "Restoring these seats would exceed the inventory limit.");
    }
    await transaction.event.update({
      where: { id: booking.eventId },
      data: { availableSeats: { increment: booking.ticketCount } },
    });

    return cancelled;
  }, eventTransactionOptions);
}

import { lockEvent } from "../../db/event-lock.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { maxPostgresInteger } from "../events/events.schema.js";
import { BookingError } from "./booking-error.js";

const transactionOptions = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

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

export function bookTickets(database: PrismaClient, userId: string, eventId: string, ticketCount: number) {
  return database.$transaction(async (transaction) => {
    const event = await lockEvent(transaction, eventId);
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
        totalPricePaise: BigInt(event.ticketPricePaise) * BigInt(ticketCount),
      },
      select: bookingDetails,
    });
  }, transactionOptions);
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
  }, transactionOptions);
}

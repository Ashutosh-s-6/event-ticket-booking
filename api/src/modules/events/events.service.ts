import { lockEvent } from "../../db/event-lock.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { EventError } from "./event-error.js";
import { maxPostgresInteger, type EventCreationInput, type EventEditInput } from "./events.schema.js";

const transactionOptions = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

function throwEventWriteError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new EventError("EVENT_CODE_ALREADY_EXISTS", "An event with this code already exists.");
  }
  throw error;
}

async function requireLockedEvent(transaction: Prisma.TransactionClient, id: string) {
  const event = await lockEvent(transaction, id);
  if (!event) throw new EventError("EVENT_NOT_FOUND", "Event not found.");
  return event;
}

export async function createEvent(database: PrismaClient, data: EventCreationInput) {
  try {
    return await database.event.create({ data });
  } catch (error) {
    throwEventWriteError(error);
  }
}

export async function updateEvent(database: PrismaClient, id: string, data: EventEditInput) {
  try {
    return await database.$transaction(async (transaction) => {
      const event = await requireLockedEvent(transaction, id);
      if (data.startsAt && data.startsAt.getTime() !== event.startsAt.getTime()) {
        const confirmedBooking = await transaction.booking.findFirst({
          where: { eventId: id, status: "CONFIRMED" },
          select: { id: true },
        });
        if (confirmedBooking) {
          throw new EventError("EVENT_HAS_CONFIRMED_BOOKINGS", "An event with confirmed bookings cannot be rescheduled.");
        }
      }

      return transaction.event.update({ where: { id }, data });
    }, transactionOptions);
  } catch (error) {
    throwEventWriteError(error);
  }
}

export async function deleteEvent(database: PrismaClient, id: string) {
  try {
    await database.$transaction(async (transaction) => {
      await requireLockedEvent(transaction, id);
      const booking = await transaction.booking.findFirst({ where: { eventId: id }, select: { id: true } });
      if (booking) throw new EventError("EVENT_HAS_BOOKINGS", "An event with booking history cannot be deleted.");

      await transaction.event.delete({ where: { id } });
    }, transactionOptions);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new EventError("EVENT_HAS_BOOKINGS", "An event with booking history cannot be deleted.");
    }
    throw error;
  }
}

export function addEventSeats(database: PrismaClient, id: string, seats: number) {
  return database.$transaction(async (transaction) => {
    const event = await requireLockedEvent(transaction, id);
    const availableSeats = event.availableSeats + seats;
    if (availableSeats > maxPostgresInteger) {
      throw new EventError("SEAT_LIMIT_EXCEEDED", "Adding these seats would exceed the inventory limit.");
    }

    return transaction.event.update({ where: { id }, data: { availableSeats } });
  }, transactionOptions);
}

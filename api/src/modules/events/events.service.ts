import { eventTransactionOptions, lockEvent } from "../../db/event-lock.js";
import { maxPostgresInteger } from "../../db/postgres.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { EventError } from "./event-error.js";
import type { EventCreationInput, EventEditInput, EventSearchInput } from "./events.schema.js";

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
    }, eventTransactionOptions);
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
    }, eventTransactionOptions);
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
    const { _sum } = await transaction.booking.aggregate({
      where: { eventId: id, status: "CONFIRMED" },
      _sum: { ticketCount: true },
    });
    if (availableSeats + (_sum.ticketCount ?? 0) > maxPostgresInteger) {
      throw new EventError("SEAT_LIMIT_EXCEEDED", "Adding these seats would exceed the inventory limit.");
    }

    return transaction.event.update({ where: { id }, data: { availableSeats } });
  }, eventTransactionOptions);
}

function startOfIstDay(date: string) {
  return new Date(date + "T00:00:00+05:30");
}

function textMatch(value: string) {
  return { contains: value.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
}

export function findUpcomingEvents(database: PrismaClient, filters: EventSearchInput = {}) {
  const startsAt: Prisma.DateTimeFilter = { gt: new Date() };
  if (filters.startDate) startsAt.gte = startOfIstDay(filters.startDate);
  if (filters.endDate) startsAt.lt = new Date(startOfIstDay(filters.endDate).getTime() + 86_400_000);

  const where: Prisma.EventWhereInput = { startsAt, category: filters.category };
  if (filters.name) where.name = textMatch(filters.name);
  if (filters.venue) where.venue = textMatch(filters.venue);
  if (filters.minPricePaise !== undefined || filters.maxPricePaise !== undefined) {
    where.ticketPricePaise = { gte: filters.minPricePaise, lte: filters.maxPricePaise };
  }

  return database.event.findMany({ where, orderBy: [{ startsAt: "asc" }, { id: "asc" }] });
}

export function listEventInventory(database: PrismaClient) {
  return database.event.findMany({ orderBy: [{ startsAt: "asc" }, { id: "asc" }] });
}

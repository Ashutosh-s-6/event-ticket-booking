import { Prisma } from "../generated/prisma/client.js";

export const eventTransactionOptions = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

export async function lockEvent(transaction: Prisma.TransactionClient, id: string) {
  const [event] = await transaction.$queryRaw<
    { startsAt: Date; availableSeats: number; ticketPricePaise: number }[]
  >`
    SELECT "starts_at" AS "startsAt",
           "available_seats" AS "availableSeats",
           "ticket_price_paise" AS "ticketPricePaise"
    FROM "events"
    WHERE "id" = ${id}::uuid
    FOR UPDATE
  `;

  return event;
}

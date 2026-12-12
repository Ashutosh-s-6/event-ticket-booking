import type { Prisma } from "../generated/prisma/client.js";

export async function lockEvent(transaction: Prisma.TransactionClient, id: string) {
  const [event] = await transaction.$queryRaw<{ startsAt: Date; availableSeats: number }[]>`
    SELECT "starts_at" AS "startsAt", "available_seats" AS "availableSeats"
    FROM "events"
    WHERE "id" = ${id}::uuid
    FOR UPDATE
  `;

  return event;
}

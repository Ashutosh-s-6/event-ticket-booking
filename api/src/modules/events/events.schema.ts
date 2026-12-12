import { z } from "zod";
import { maxPostgresInteger } from "../../db/postgres.js";
import { EventCategory } from "../../generated/prisma/enums.js";

const nonnegativeInteger = z.number().int().min(0).max(maxPostgresInteger);
const requiredText = z.string().trim().min(1);

const eventDetails = z.strictObject({
  code: requiredText.toUpperCase().max(255),
  name: requiredText,
  venue: requiredText,
  category: z.enum(EventCategory),
  startsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  ticketPricePaise: nonnegativeInteger,
});

export const eventCreationSchema = eventDetails.extend({ availableSeats: nonnegativeInteger });
export const eventEditSchema = eventDetails.partial().refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one event field to update.",
});
export const eventIdSchema = z.object({ id: z.uuid() });
export const addSeatsSchema = z.strictObject({
  seats: z.number().int().min(1).max(maxPostgresInteger),
});

const priceQuery = z.string().regex(/^\d+$/).transform(Number).pipe(nonnegativeInteger);

export const eventSearchSchema = z.strictObject({
  name: requiredText.optional(),
  venue: requiredText.optional(),
  category: requiredText.toUpperCase().pipe(z.enum(EventCategory)).optional(),
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
  minPricePaise: priceQuery.optional(),
  maxPricePaise: priceQuery.optional(),
}).refine(({ startDate, endDate }) => !startDate || !endDate || startDate <= endDate, {
  path: ["endDate"],
  message: "End date must be on or after the start date.",
}).refine(({ minPricePaise, maxPricePaise }) =>
  minPricePaise === undefined || maxPricePaise === undefined || minPricePaise <= maxPricePaise, {
  path: ["maxPricePaise"],
  message: "Maximum price must be at least the minimum price.",
});

export type EventCreationInput = z.infer<typeof eventCreationSchema>;
export type EventEditInput = z.infer<typeof eventEditSchema>;
export type EventSearchInput = z.infer<typeof eventSearchSchema>;

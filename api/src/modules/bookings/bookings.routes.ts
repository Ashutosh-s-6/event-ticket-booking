import { Router, json, type ErrorRequestHandler } from "express";
import { z } from "zod";
import type { getPrismaClient } from "../../db/client.js";
import { authenticationMiddleware } from "../../middleware/authentication.js";
import { validationResponse } from "../../middleware/validation-response.js";
import { findSessionUser } from "../auth/login.service.js";
import { maxPostgresInteger } from "../events/events.schema.js";
import { BookingError } from "./booking-error.js";
import { bookTickets, cancelBooking, listUserBookings } from "./bookings.service.js";

const idSchema = z.object({ id: z.uuid() });
const ticketRequest = z.strictObject({
  tickets: z.number().int().min(1).max(maxPostgresInteger),
});

function bookingJson<T extends { totalPricePaise: bigint }>(booking: T) {
  return { ...booking, totalPricePaise: booking.totalPricePaise.toString() };
}

const handleBookingError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) return next(error);
  if (error instanceof z.ZodError) {
    response.status(400).json(validationResponse("Invalid booking input.", error));
    return;
  }
  if (error instanceof BookingError) {
    const notFound = error.code === "BOOKING_NOT_FOUND" || error.code === "EVENT_NOT_FOUND";
    response.status(notFound ? 404 : 409).json({ code: error.code, message: error.message });
    return;
  }
  if (error instanceof SyntaxError && "type" in error && error.type === "entity.parse.failed") {
    response.status(400).json({ code: "VALIDATION_ERROR", message: "Invalid JSON body." });
    return;
  }
  if (typeof error === "object" && error && "type" in error && error.type === "entity.too.large") {
    response.status(413).json({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." });
    return;
  }
  console.error("Booking request failed.", error);
  response.status(500).json({ code: "INTERNAL_ERROR", message: "The booking request could not be completed." });
};

export function eventBookingRoutes(getDatabase: typeof getPrismaClient) {
  const router = Router({ mergeParams: true });
  router.post("/", json(), async (request, response) => {
    const { id } = idSchema.parse(request.params);
    const { tickets } = ticketRequest.parse(request.body);
    const booking = await bookTickets(getDatabase(), response.locals.user.id, id, tickets);
    response.status(201).json(bookingJson(booking));
  });
  router.use(handleBookingError);
  return router;
}

export function bookingRoutes(getDatabase: typeof getPrismaClient) {
  const router = Router();
  router.use(...authenticationMiddleware((id) => findSessionUser(getDatabase(), id)));
  router.get("/me", async (_request, response) => {
    const bookings = await listUserBookings(getDatabase(), response.locals.user.id);
    response.json(bookings.map(bookingJson));
  });
  router.post("/:id/cancel", async (request, response) => {
    const { id } = idSchema.parse(request.params);
    const booking = await cancelBooking(getDatabase(), response.locals.user.id, id);
    response.json(bookingJson(booking));
  });
  router.use(handleBookingError);
  return router;
}

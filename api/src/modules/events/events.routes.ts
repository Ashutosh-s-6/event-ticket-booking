import { Router, json, type ErrorRequestHandler } from "express";
import type { ZodError, ZodType } from "zod";
import type { getPrismaClient } from "../../db/client.js";
import { authenticationMiddleware, requireAdmin } from "../../middleware/authentication.js";
import { validationResponse } from "../../middleware/validation-response.js";
import { findSessionUser } from "../auth/login.service.js";
import { eventBookingRoutes } from "../bookings/bookings.routes.js";
import { EventError } from "./event-error.js";
import { addSeatsSchema, eventCreationSchema, eventEditSchema, eventIdSchema, eventSearchSchema } from "./events.schema.js";
import { addEventSeats, createEvent, deleteEvent, findUpcomingEvents, listEventInventory, updateEvent } from "./events.service.js";

class InvalidEventRequest extends Error {
  constructor(readonly validation: ZodError) {
    super("Invalid event input.");
  }
}

function parse<T>(schema: ZodType<T>, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new InvalidEventRequest(parsed.error);
  return parsed.data;
}

const handleEventError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (error instanceof InvalidEventRequest) {
    response.status(400).json(validationResponse(error.message, error.validation));
    return;
  }
  if (error instanceof EventError) {
    response.status(error.code === "EVENT_NOT_FOUND" ? 404 : 409).json({
      code: error.code,
      message: error.message,
    });
    return;
  }
  next(error);
};

export function eventRoutes(getDatabase: typeof getPrismaClient) {
  const router = Router();
  const parseJson = json();
  router.use(...authenticationMiddleware((id) => findSessionUser(getDatabase(), id)));

  router.get("/", async (_request, response) => {
    response.json(await findUpcomingEvents(getDatabase()));
  });

  router.get("/search", async (request, response) => {
    const filters = parse(eventSearchSchema, request.query);
    response.json(await findUpcomingEvents(getDatabase(), filters));
  });

  router.get("/manage", requireAdmin, async (_request, response) => {
    response.json(await listEventInventory(getDatabase()));
  });

  router.post("/", requireAdmin, parseJson, async (request, response) => {
    const input = parse(eventCreationSchema, request.body);
    response.status(201).json(await createEvent(getDatabase(), input));
  });

  router.put("/:id", requireAdmin, parseJson, async (request, response) => {
    const { id } = parse(eventIdSchema, request.params);
    const input = parse(eventEditSchema, request.body);
    response.json(await updateEvent(getDatabase(), id, input));
  });

  router.delete("/:id", requireAdmin, async (request, response) => {
    const { id } = parse(eventIdSchema, request.params);
    await deleteEvent(getDatabase(), id);
    response.status(204).end();
  });

  router.post("/:id/add-seats", requireAdmin, parseJson, async (request, response) => {
    const { id } = parse(eventIdSchema, request.params);
    const { seats } = parse(addSeatsSchema, request.body);
    response.json(await addEventSeats(getDatabase(), id, seats));
  });

  router.use("/:id/book", eventBookingRoutes(getDatabase));
  router.use(handleEventError);
  return router;
}

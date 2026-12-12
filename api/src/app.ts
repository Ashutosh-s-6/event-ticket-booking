import express from "express";
import { getPrismaClient } from "./db/client.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { bookingRoutes } from "./modules/bookings/bookings.routes.js";
import { eventRoutes } from "./modules/events/events.routes.js";

export function createApp(getDatabase = getPrismaClient) {
  const app = express();
  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok" });
  });
  app.use("/api/auth", authRoutes(getDatabase));
  app.use("/api/events", eventRoutes(getDatabase));
  app.use("/api/bookings", bookingRoutes(getDatabase));
  return app;
}

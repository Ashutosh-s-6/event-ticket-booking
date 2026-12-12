import express from "express";
import { getPrismaClient } from "./db/client.js";
import { apiErrorHandler } from "./middleware/api-errors.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { bookingRoutes } from "./modules/bookings/bookings.routes.js";
import { eventRoutes } from "./modules/events/events.routes.js";

export function createApp(getDatabase = getPrismaClient) {
  const app = express();
  const trustedProxies = process.env.TRUSTED_PROXIES?.split(",").map((proxy) => proxy.trim()).filter(Boolean);
  if (trustedProxies?.length) app.set("trust proxy", trustedProxies);
  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok" });
  });
  app.use("/api/auth", authRoutes(getDatabase));
  app.use("/api/events", eventRoutes(getDatabase));
  app.use("/api/bookings", bookingRoutes(getDatabase));
  app.use("/api", (_request, response) => {
    response.status(404).json({ code: "NOT_FOUND", message: "API route not found." });
  });
  app.use(apiErrorHandler);
  return app;
}

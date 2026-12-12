import express from "express";
import { getPrismaClient } from "./db/client.js";
import { authRoutes } from "./modules/auth/auth.routes.js";

export function createApp(getDatabase = getPrismaClient) {
  const app = express();
  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok" });
  });
  app.use("/api/auth", authRoutes(getDatabase));
  return app;
}

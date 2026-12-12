import express from "express";
import { getPrismaClient } from "./db/client.js";
import { registrationController } from "./modules/auth/registration.controller.js";
import { registerUser } from "./modules/auth/registration.service.js";

export function createApp(getDatabase = getPrismaClient) {
  const app = express();
  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok" });
  });
  app.post(
    "/api/auth/register",
    express.json(),
    registrationController((input) => registerUser(getDatabase(), input)),
  );
  return app;
}

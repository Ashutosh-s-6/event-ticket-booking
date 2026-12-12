import { Router, json } from "express";
import type { getPrismaClient } from "../../db/client.js";
import { authenticationMiddleware, requireSameOrigin } from "../../middleware/authentication.js";
import { loginController } from "./login.controller.js";
import { findSessionUser, verifyCredentials } from "./login.service.js";
import { registrationController } from "./registration.controller.js";
import { registerUser } from "./registration.service.js";

export function authRoutes(getDatabase: typeof getPrismaClient) {
  const router = Router();
  const parseJson = json();

  router.post("/register", requireSameOrigin, parseJson, registrationController(
    (input) => registerUser(getDatabase(), input),
  ));
  router.post("/login", requireSameOrigin, parseJson, loginController(
    (input) => verifyCredentials(getDatabase(), input),
  ));
  router.get("/me", ...authenticationMiddleware((id) => findSessionUser(getDatabase(), id)),
    (_request, response) => {
      response.set("Cache-Control", "no-store").json(response.locals.user);
    },
  );

  return router;
}

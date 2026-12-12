import { Router, json } from "express";
import { rateLimit } from "express-rate-limit";
import type { getPrismaClient } from "../../db/client.js";
import { authenticationMiddleware, requireSameOrigin } from "../../middleware/authentication.js";
import { loginController } from "./login.controller.js";
import { findSessionUser, verifyCredentials } from "./login.service.js";
import { registrationController } from "./registration.controller.js";
import { registerUser } from "./registration.service.js";
import { clearSessionCookies } from "./session.js";

function authRateLimit(limit: number, minutes: number) {
  return rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { code: "RATE_LIMITED", message: "Too many attempts. Please try again later." },
  });
}

export function authRoutes(getDatabase: typeof getPrismaClient) {
  const router = Router();
  const parseJson = json();
  const authenticate = authenticationMiddleware((id) => findSessionUser(getDatabase(), id));

  router.post("/register", requireSameOrigin, authRateLimit(12, 60), parseJson, registrationController(
    (input) => registerUser(getDatabase(), input),
  ));
  router.post("/login", requireSameOrigin, authRateLimit(20, 15), parseJson, loginController(
    (input) => verifyCredentials(getDatabase(), input),
  ));
  router.get("/me", ...authenticate,
    (_request, response) => {
      response.set("Cache-Control", "no-store").json(response.locals.user);
    },
  );
  router.post("/logout", ...authenticate, (_request, response) => {
    clearSessionCookies(response);
    response.set("Cache-Control", "no-store").status(204).end();
  });

  return router;
}

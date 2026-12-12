import cookieParser from "cookie-parser";
import type { RequestHandler } from "express";
import { appOrigin } from "../modules/auth/auth.config.js";
import type { findSessionUser } from "../modules/auth/login.service.js";
import { csrfCookie, readSession, sessionCookie, validCsrfToken } from "../modules/auth/session.js";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const authenticationRequired = { code: "AUTHENTICATION_REQUIRED", message: "Sign in to continue." };
const forbiddenOrigin = { code: "FORBIDDEN_ORIGIN", message: "Request origin is not allowed." };

export const requireSameOrigin: RequestHandler = (request, response, next) => {
  if (request.get("Origin") !== appOrigin()) {
    response.status(403).json(forbiddenOrigin);
    return;
  }
  next();
};

export const requireAdmin: RequestHandler = (_request, response, next) => {
  if (response.locals.user?.role !== "ADMIN") {
    response.status(403).json({ code: "ADMIN_REQUIRED", message: "Administrator access is required." });
    return;
  }
  next();
};

export function authenticationMiddleware(
  findUser: (id: string) => ReturnType<typeof findSessionUser>,
) {
  const requireSession: RequestHandler = async (request, response, next) => {
    const session = await readSession(request.cookies[sessionCookie]);
    if (!session) {
      response.status(401).json(authenticationRequired);
      return;
    }

    if (!safeMethods.has(request.method)) {
      if (request.get("Origin") !== appOrigin()) {
        response.status(403).json(forbiddenOrigin);
        return;
      }
      if (!validCsrfToken(session.sessionId, request.cookies[csrfCookie], request.get("X-CSRF-Token"))) {
        response.status(403).json({ code: "INVALID_CSRF_TOKEN", message: "Invalid CSRF token." });
        return;
      }
    }

    const user = await findUser(session.userId);
    if (!user) {
      response.status(401).json(authenticationRequired);
      return;
    }

    response.locals.user = user;
    next();
  };

  return [cookieParser(), requireSession] as const;
}

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { errors, jwtVerify, SignJWT } from "jose";
import type { Response } from "express";
import { appOrigin, authSecret } from "./auth.config.js";

export const sessionCookie = "event_session";
export const csrfCookie = "event_csrf";
const sessionSeconds = 60 * 60;
const issuer = "event-ticket-booking";
const audience = "event-ticket-api";

function signedCsrfToken(sessionId: string, nonce: string) {
  const signature = createHmac("sha256", authSecret())
    .update(`event-ticket-booking:csrf:v1:${sessionId}:${nonce}`)
    .digest("base64url");
  return `${nonce}.${signature}`;
}

export function validCsrfToken(sessionId: string, cookie: unknown, header: string | undefined) {
  if (!header || header !== cookie) return false;

  const nonce = header.split(".", 1)[0];
  const expected = Buffer.from(signedCsrfToken(sessionId, nonce));
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function cookieOptions() {
  return { sameSite: "lax" as const, secure: appOrigin().startsWith("https://"), path: "/" };
}

export async function setSessionCookies(response: Response, userId: string) {
  const sessionId = randomUUID();
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setJti(sessionId)
    .setIssuedAt()
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(Math.floor(Date.now() / 1000) + sessionSeconds)
    .sign(authSecret());

  const options = { ...cookieOptions(), maxAge: sessionSeconds * 1000 };
  response.cookie(sessionCookie, token, { ...options, httpOnly: true });
  response.cookie(csrfCookie, signedCsrfToken(sessionId, randomUUID()), options);
}

export function clearSessionCookies(response: Response) {
  const options = cookieOptions();
  response.clearCookie(sessionCookie, { ...options, httpOnly: true });
  response.clearCookie(csrfCookie, options);
}

export async function readSession(token: unknown) {
  if (typeof token !== "string") return null;

  try {
    const { payload } = await jwtVerify(token, authSecret(), {
      algorithms: ["HS256"],
      issuer,
      audience,
      typ: "JWT",
      requiredClaims: ["sub", "jti", "exp"],
    });

    if (typeof payload.sub !== "string" || typeof payload.jti !== "string") return null;
    return { userId: payload.sub, sessionId: payload.jti };
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}

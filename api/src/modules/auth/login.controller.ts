import type { RequestHandler } from "express";
import { z } from "zod";
import { loginSchema, type LoginInput } from "./login.schema.js";
import type { verifyCredentials } from "./login.service.js";
import { setSessionCookies } from "./session.js";

export function loginController(
  verify: (input: LoginInput) => ReturnType<typeof verifyCredentials>,
): RequestHandler {
  return async (request, response) => {
    const input = loginSchema.safeParse(request.body);
    if (!input.success) {
      const { fieldErrors, formErrors } = z.flattenError(input.error);
      response.status(400).json({
        code: "VALIDATION_ERROR",
        message: "Invalid login input.",
        details: formErrors.length ? { ...fieldErrors, body: formErrors } : fieldErrors,
      });
      return;
    }

    const user = await verify(input.data);
    if (!user) {
      response.status(401).json({ code: "INVALID_CREDENTIALS", message: "Invalid email or password." });
      return;
    }

    await setSessionCookies(response, user.id);
    response.set("Cache-Control", "no-store").json(user);
  };
}

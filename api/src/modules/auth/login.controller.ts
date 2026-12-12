import type { RequestHandler } from "express";
import { validationResponse } from "../../middleware/validation-response.js";
import { loginSchema, type LoginInput } from "./credentials.schema.js";
import type { verifyCredentials } from "./login.service.js";
import { setSessionCookies } from "./session.js";

export function loginController(
  verify: (input: LoginInput) => ReturnType<typeof verifyCredentials>,
): RequestHandler {
  return async (request, response) => {
    const input = loginSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json(validationResponse("Invalid login input.", input.error));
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

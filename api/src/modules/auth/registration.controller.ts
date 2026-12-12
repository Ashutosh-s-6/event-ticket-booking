import type { RequestHandler } from "express";
import { registrationSchema, type RegistrationInput } from "./registration.schema.js";
import type { registerUser } from "./registration.service.js";

export function registrationController(
  register: (input: RegistrationInput) => ReturnType<typeof registerUser>,
): RequestHandler {
  return async (request, response) => {
    const input = registrationSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ code: "VALIDATION_ERROR", message: "Invalid registration input." });
      return;
    }

    const user = await register(input.data);
    response.status(201).json(user);
  };
}

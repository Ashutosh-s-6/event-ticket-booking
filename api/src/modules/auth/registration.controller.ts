import type { RequestHandler } from "express";
import { z } from "zod";
import { registrationSchema, type RegistrationInput } from "./registration.schema.js";
import { EmailAlreadyRegisteredError, type registerUser } from "./registration.service.js";

export function registrationController(
  register: (input: RegistrationInput) => ReturnType<typeof registerUser>,
): RequestHandler {
  return async (request, response) => {
    const input = registrationSchema.safeParse(request.body);
    if (!input.success) {
      const { fieldErrors, formErrors } = z.flattenError(input.error);
      response.status(400).json({
        code: "VALIDATION_ERROR",
        message: "Invalid registration input.",
        details: formErrors.length ? { ...fieldErrors, body: formErrors } : fieldErrors,
      });
      return;
    }

    try {
      const user = await register(input.data);
      response.status(201).json(user);
    } catch (error) {
      if (!(error instanceof EmailAlreadyRegisteredError)) throw error;
      response.status(409).json({ code: "EMAIL_ALREADY_REGISTERED", message: error.message });
    }
  };
}

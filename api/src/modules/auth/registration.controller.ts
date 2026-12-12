import type { RequestHandler } from "express";
import { validationResponse } from "../../middleware/validation-response.js";
import { registrationSchema, type RegistrationInput } from "./credentials.schema.js";
import { EmailAlreadyRegisteredError, type registerUser } from "./registration.service.js";

export function registrationController(
  register: (input: RegistrationInput) => ReturnType<typeof registerUser>,
): RequestHandler {
  return async (request, response) => {
    const input = registrationSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json(validationResponse("Invalid registration input.", input.error));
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

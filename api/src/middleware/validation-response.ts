import { z } from "zod";

export function validationResponse(message: string, error: z.ZodError) {
  const { fieldErrors, formErrors } = z.flattenError(error);
  return {
    code: "VALIDATION_ERROR",
    message,
    details: formErrors.length ? { ...fieldErrors, body: formErrors } : fieldErrors,
  };
}

import { z } from "zod";

export const registrationSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().refine((password) => Array.from(password).length >= 15, {
    message: "Password must be at least 15 characters.",
  }),
});

export type RegistrationInput = z.infer<typeof registrationSchema>;

import { z } from "zod";

const normalizedEmail = z.string().trim().toLowerCase().pipe(z.email());

export const registrationSchema = z.strictObject({
  email: normalizedEmail,
  password: z.string().refine((password) => Array.from(password).length >= 15, {
    message: "Password must be at least 15 characters.",
  }),
});

export const loginSchema = z.strictObject({
  email: normalizedEmail,
  password: z.string().min(1),
});

export type RegistrationInput = z.infer<typeof registrationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

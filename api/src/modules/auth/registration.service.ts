import { argon2id, hash } from "argon2";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { RegistrationInput } from "./registration.schema.js";

export async function registerUser(database: PrismaClient, input: RegistrationInput) {
  const passwordHash = await hash(input.password, { type: argon2id });

  return database.user.create({
    data: { email: input.email, passwordHash },
    select: { id: true, email: true, role: true },
  });
}

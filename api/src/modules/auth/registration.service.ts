import { argon2id, hash } from "argon2";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import type { RegistrationInput } from "./registration.schema.js";

export class EmailAlreadyRegisteredError extends Error {}

export async function registerUser(database: PrismaClient, input: RegistrationInput) {
  const passwordHash = await hash(input.password, { type: argon2id });

  try {
    return await database.user.create({
      data: { email: input.email, passwordHash },
      select: { id: true, email: true, role: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new EmailAlreadyRegisteredError("Email is already registered.");
    }
    throw error;
  }
}

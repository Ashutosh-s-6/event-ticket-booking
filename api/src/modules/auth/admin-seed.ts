import { argon2id, hash } from "argon2";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { RegistrationInput } from "./credentials.schema.js";

export async function seedAdministrator(database: PrismaClient, input: RegistrationInput) {
  const passwordHash = await hash(input.password, { type: argon2id });
  const user = await database.user.upsert({
    where: { email: input.email },
    create: { email: input.email, passwordHash, role: "ADMIN" },
    update: {},
    select: { id: true, role: true },
  });

  if (user.role !== "ADMIN") {
    throw new Error("ADMIN_EMAIL belongs to a regular user. Use a different email for the administrator.");
  }
  return user;
}

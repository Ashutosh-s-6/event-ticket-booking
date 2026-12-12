import { verify } from "argon2";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { LoginInput } from "./credentials.schema.js";

// A hash of a fixed, non-secret string so unknown emails still incur a password check.
const dummyPasswordHash =
  "$argon2id$v=19$m=65536,t=3,p=4$Zj2BCdWa+hjPnFHPWjnNlg$XtiHJndMnHIzcQrER1Iv3Z2tY3r06AM0u8EYScdeAvU";

export async function verifyCredentials(database: PrismaClient, input: LoginInput) {
  const user = await database.user.findUnique({
    where: { email: input.email },
    select: { id: true, email: true, role: true, passwordHash: true },
  });
  const passwordMatches = await verify(user?.passwordHash ?? dummyPasswordHash, input.password);
  if (!user || !passwordMatches) return null;

  return { id: user.id, email: user.email, role: user.role };
}

export function findSessionUser(database: PrismaClient, id: string) {
  return database.user.findUnique({
    where: { id },
    select: { id: true, email: true, role: true },
  });
}

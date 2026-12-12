import { getPrismaClient } from "../src/db/client.js";
import { seedAdministrator } from "../src/modules/auth/admin-seed.js";
import { registrationSchema } from "../src/modules/auth/credentials.schema.js";

const credentials = registrationSchema.safeParse({
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
});
if (!credentials.success) {
  throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 15 characters) before seeding.");
}

const database = getPrismaClient();
try {
  await seedAdministrator(database, credentials.data);
  console.log("Administrator is ready.");
} finally {
  await database.$disconnect();
}

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { appOrigin, authSecret } from "./modules/auth/auth.config.js";

const environmentFile = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(environmentFile)) process.loadEnvFile(environmentFile);

const port = Number(process.env.PORT ?? 3000);
const production = process.env.NODE_ENV === "production";
const host = production ? "0.0.0.0" : "127.0.0.1";
const frontend = new URL("../../web/dist/", import.meta.url);

if (production) {
  appOrigin();
  authSecret();
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required in production.");
  if (!existsSync(new URL("index.html", frontend))) {
    throw new Error("Production frontend is missing. Run npm run build from the repository root.");
  }
}

createApp(undefined, production ? fileURLToPath(frontend) : undefined).listen(port, host, () => {
  console.log(`Server listening on http://${host}:${port}`);
});

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const localTestEnvironment = fileURLToPath(new URL("../.env.test.local", import.meta.url));
if (existsSync(localTestEnvironment)) process.loadEnvFile(localTestEnvironment);

export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: ["tests/integration/setup.ts"],
    fileParallelism: false
  }
});

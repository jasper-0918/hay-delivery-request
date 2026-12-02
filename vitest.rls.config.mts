// Runs only the RLS integration test, against the Supabase project in .env.local (npm run test:rls).
// Standalone on purpose: mergeConfig would concatenate include/exclude with the unit test config.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

const envFile = new URL("./.env.local", import.meta.url);
if (!existsSync(envFile)) {
  throw new Error("npm run test:rls needs .env.local. Copy .env.example to .env.local and fill it in.");
}

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.integration.test.ts"],
    env: parseEnv(readFileSync(envFile, "utf8")) as Record<string, string>,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});

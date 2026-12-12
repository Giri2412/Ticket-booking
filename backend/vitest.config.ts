import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    fileParallelism: false,
    globalSetup: "./tests/globalSetup.ts",
    hookTimeout: 20000,
    env: {
      DATABASE_URL: "file:./test.db",
      JWT_SECRET: "test-jwt-secret",
    },
  },
});

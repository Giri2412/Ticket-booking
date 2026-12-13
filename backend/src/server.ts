import "dotenv/config";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";
import { ensureSeeded } from "./seed";

if (
  process.env.NODE_ENV === "production" &&
  (!process.env.JWT_SECRET ||
    process.env.JWT_SECRET === "change-me-in-production" ||
    process.env.JWT_SECRET === "dev-secret-change-in-production")
) {
  throw new Error(
    "JWT_SECRET must be set to a strong unique secret in production"
  );
}

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

ensureSeeded().catch((err) => {
  console.error("Auto-seed warning:", err);
});

const server = app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

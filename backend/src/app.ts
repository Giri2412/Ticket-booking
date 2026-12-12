import fs from "node:fs";
import path from "node:path";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { prisma } from "./lib/prisma";
import { createRateLimiter, securityHeaders } from "./middleware/security";
import { authRouter } from "./routes/auth";
import { bookingsRouter } from "./routes/bookings";
import { eventsRouter } from "./routes/events";
import { couponsRouter, paymentsRouter } from "./routes/payments";
import { HttpError } from "./utils/httpError";

export interface AppOptions {
  authRateLimitMax?: number;
  authRateLimitWindowMs?: number;
  serveFrontend?: boolean;
  frontendDistPath?: string;
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  const allowedOrigin = process.env.CORS_ORIGIN?.trim();

  app.disable("x-powered-by");
  app.use(securityHeaders);
  app.use(
    cors(
      allowedOrigin
        ? { origin: allowedOrigin.split(",").map((s) => s.trim()) }
        : undefined
    )
  );
  app.use(express.json({ limit: "100kb" }));

  const serviceInfo = {
    service: "Eventora Box Office API",
    status: "ok",
    health: "/api/health",
  };

  app.get("/api", (_req, res) => {
    res.status(200).json(serviceInfo);
  });

  const healthHandler = async (_req: Request, res: Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        status: "ok",
        database: "connected",
        uptime: Math.floor(process.uptime()),
      });
    } catch {
      res.status(503).json({
        status: "error",
        database: "disconnected",
      });
    }
  };

  app.get("/health", healthHandler);
  app.get("/api/health", healthHandler);

  const authLimiter = createRateLimiter({
    windowMs: options.authRateLimitWindowMs ?? 60_000,
    max: options.authRateLimitMax ?? 60,
  });

  app.use("/api/auth", authLimiter, authRouter);
  app.use("/api/events", eventsRouter);
  app.use("/api/bookings", bookingsRouter);
  app.use("/api/payments", paymentsRouter);
  app.use("/api/coupons", couponsRouter);

  const shouldServeFrontend =
    options.serveFrontend ??
    (process.env.NODE_ENV !== "test" && process.env.VITEST !== "true");
  const distDir =
    options.frontendDistPath ?? path.resolve(__dirname, "../../frontend/dist");
  const indexHtml = path.join(distDir, "index.html");

  if (shouldServeFrontend && fs.existsSync(indexHtml)) {
    app.use(express.static(distDir));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api") || req.path === "/health") {
        next();
        return;
      }
      res.sendFile(indexHtml);
    });
  } else {
    app.get("/", (_req, res) => {
      res.status(200).json(serviceInfo);
    });
  }

  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      const bodyErr = err as { type?: string; status?: number };
      if (bodyErr?.type === "entity.parse.failed") {
        res.status(400).json({ error: "Invalid JSON payload" });
        return;
      }
      if (bodyErr?.type === "entity.too.large") {
        res.status(413).json({ error: "Request payload too large" });
        return;
      }
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  );

  return app;
}

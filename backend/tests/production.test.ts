import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signToken } from "../src/middleware/auth";

describe("Production Hardening & Health", () => {
  const app = createApp();

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("GET / and GET /health return service info and DB health status", async () => {
    const rootRes = await request(app).get("/");
    expect(rootRes.status).toBe(200);
    expect(rootRes.body).toMatchObject({
      service: "Eventora Box Office API",
      status: "ok",
    });

    const healthAlias = await request(app).get("/health");
    expect(healthAlias.status).toBe(200);
    expect(healthAlias.body).toMatchObject({
      status: "ok",
      database: "connected",
    });
  });

  it("GET /api/health verifies database connectivity and returns uptime", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: "ok",
      database: "connected",
    });
    expect(res.body.uptime).toEqual(expect.any(Number));
  });

  it("sets defensive security headers and omits X-Powered-By", async () => {
    const res = await request(app).get("/api/health");

    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
  });

  it("rejects booking tickets for a past event with 409", async () => {
    const passwordHash = await bcrypt.hash("password123", 10);
    const user = await prisma.user.create({
      data: {
        name: "Past Tester",
        email: `past-${Date.now()}@example.com`,
        passwordHash,
        role: "USER",
      },
    });
    const token = signToken(user);

    const pastEvent = await prisma.event.create({
      data: {
        code: `PAST-${Date.now()}`,
        title: "Yesterday Concert",
        description: "Already happened",
        venue: "Old Hall",
        category: "concert",
        date: new Date(Date.now() - 24 * 60 * 60 * 1000),
        totalSeats: 50,
        availableSeats: 50,
        priceCents: 1500,
      },
    });

    const res = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${token}`)
      .send({ eventId: pastEvent.id, seats: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/past/i);
  });

  it("rate limits excessive auth requests when limit is exceeded", async () => {
    const limitedApp = createApp({ authRateLimitMax: 3 });

    for (let i = 0; i < 3; i++) {
      await request(limitedApp).post("/api/auth/login").send({
        email: "nobody@example.com",
        password: "wrong",
      });
    }

    const blocked = await request(limitedApp).post("/api/auth/login").send({
      email: "nobody@example.com",
      password: "wrong",
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/too many/i);
  });

  it("serves built frontend SPA on / when serveFrontend is enabled while keeping /api JSON", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eventora-ui-"));
    fs.writeFileSync(
      path.join(tmpDir, "index.html"),
      "<!doctype html><html><body><div id='root'>Eventora UI</div></body></html>"
    );

    try {
      const fullApp = createApp({
        serveFrontend: true,
        frontendDistPath: tmpDir,
      });

      const uiRes = await request(fullApp).get("/");
      expect(uiRes.status).toBe(200);
      expect(uiRes.headers["content-type"]).toMatch(/text\/html/);
      expect(uiRes.text).toContain("Eventora UI");

      const apiRes = await request(fullApp).get("/api");
      expect(apiRes.status).toBe(200);
      expect(apiRes.body).toMatchObject({
        service: "Eventora Box Office API",
        status: "ok",
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

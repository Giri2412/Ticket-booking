import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signToken } from "../src/middleware/auth";

const app = createApp();

describe("Bugfix Regressions", () => {
  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("returns 400 instead of 500 for malformed JSON payloads", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{invalid json");

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/json/i);
  });

  it("rejects null or empty date strings on PUT /api/events/:id with 400", async () => {
    const passwordHash = await bcrypt.hash("password123", 10);
    const admin = await prisma.user.create({
      data: {
        name: "Admin",
        email: `admin-bug-${Date.now()}@example.com`,
        passwordHash,
        role: "ADMIN",
      },
    });
    const token = signToken(admin);

    const event = await prisma.event.create({
      data: {
        code: "BUG-01",
        title: "Valid Event",
        description: "Test",
        venue: "Hall",
        category: "concert",
        date: new Date("2027-10-01T18:00:00Z"),
        totalSeats: 20,
        availableSeats: 20,
        priceCents: 1000,
      },
    });

    const nullDateRes = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ date: null });
    expect(nullDateRes.status).toBe(400);

    const emptyDateRes = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ date: "" });
    expect(emptyDateRes.status).toBe(400);
  });
});

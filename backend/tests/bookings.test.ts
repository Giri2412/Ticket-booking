import { execSync } from "node:child_process";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signToken } from "../src/middleware/auth";

const app = createApp();

async function createUser(role: "USER" | "ADMIN", suffix: string) {
  const passwordHash = await bcrypt.hash("password123", 10);
  const user = await prisma.user.create({
    data: {
      name: `${role} ${suffix}`,
      email: `${role.toLowerCase()}-${suffix}-${Date.now()}@example.com`,
      passwordHash,
      role,
    },
  });
  return { user, token: signToken(user) };
}

async function createEvent(overrides?: Partial<{ totalSeats: number; availableSeats: number; priceCents: number }>) {
  const totalSeats = overrides?.totalSeats ?? 10;
  const availableSeats = overrides?.availableSeats ?? totalSeats;
  return prisma.event.create({
    data: {
      title: "Live Concert",
      description: "Main stage concert",
      venue: "City Arena",
      date: new Date("2027-09-15T19:30:00Z"),
      totalSeats,
      availableSeats,
      priceCents: overrides?.priceCents ?? 2500,
    },
  });
}

describe("Bookings API", () => {
  beforeAll(() => {
    execSync("npx prisma migrate deploy", {
      stdio: "inherit",
      env: { ...process.env },
    });
  });

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("POST /api/bookings", () => {
    it("requires authentication", async () => {
      const event = await createEvent();
      const res = await request(app)
        .post("/api/bookings")
        .send({ eventId: event.id, seats: 2 });
      expect(res.status).toBe(401);
    });

    it("books seats atomically, computes totalPriceCents, and decrements availableSeats", async () => {
      const { token } = await createUser("USER", "alice");
      const event = await createEvent({ totalSeats: 10, priceCents: 3000 });

      const res = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${token}`)
        .send({ eventId: event.id, seats: 3 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        eventId: event.id,
        seats: 3,
        totalPriceCents: 9000,
        status: "CONFIRMED",
      });

      const updatedEvent = await prisma.event.findUnique({
        where: { id: event.id },
      });
      expect(updatedEvent?.availableSeats).toBe(7);
    });

    it("rejects invalid seats, missing event, or insufficient seats", async () => {
      const { token } = await createUser("USER", "bob");
      const event = await createEvent({ totalSeats: 2 });

      const badSeats = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${token}`)
        .send({ eventId: event.id, seats: 0 });
      expect(badSeats.status).toBe(400);

      const missingEvent = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${token}`)
        .send({ eventId: 999999, seats: 1 });
      expect(missingEvent.status).toBe(404);

      const oversell = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${token}`)
        .send({ eventId: event.id, seats: 5 });
      expect(oversell.status).toBe(409);
    });

    it("prevents overselling under concurrent booking requests", async () => {
      const u1 = await createUser("USER", "c1");
      const u2 = await createUser("USER", "c2");
      const event = await createEvent({ totalSeats: 2 });

      const [res1, res2] = await Promise.all([
        request(app)
          .post("/api/bookings")
          .set("Authorization", `Bearer ${u1.token}`)
          .send({ eventId: event.id, seats: 2 }),
        request(app)
          .post("/api/bookings")
          .set("Authorization", `Bearer ${u2.token}`)
          .send({ eventId: event.id, seats: 2 }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([201, 409]);

      const updatedEvent = await prisma.event.findUnique({
        where: { id: event.id },
      });
      expect(updatedEvent?.availableSeats).toBe(0);
    });
  });

  describe("GET /api/bookings/me and GET /api/bookings", () => {
    it("returns only current user bookings on /me and all bookings for ADMIN", async () => {
      const u1 = await createUser("USER", "m1");
      const u2 = await createUser("USER", "m2");
      const admin = await createUser("ADMIN", "adm");
      const event = await createEvent({ totalSeats: 20 });

      await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${u1.token}`)
        .send({ eventId: event.id, seats: 2 });
      await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${u2.token}`)
        .send({ eventId: event.id, seats: 3 });

      const myRes = await request(app)
        .get("/api/bookings/me")
        .set("Authorization", `Bearer ${u1.token}`);
      expect(myRes.status).toBe(200);
      expect(myRes.body.bookings).toHaveLength(1);
      expect(myRes.body.bookings[0].seats).toBe(2);
      expect(myRes.body.bookings[0].event.title).toBe("Live Concert");

      const forbiddenAll = await request(app)
        .get("/api/bookings")
        .set("Authorization", `Bearer ${u1.token}`);
      expect(forbiddenAll.status).toBe(403);

      const adminAll = await request(app)
        .get("/api/bookings")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(adminAll.status).toBe(200);
      expect(adminAll.body.bookings).toHaveLength(2);
      expect(adminAll.body.bookings[0].user.passwordHash).toBeUndefined();
    });
  });

  describe("PATCH /api/bookings/:id/cancel", () => {
    it("cancels own booking, restores availableSeats, blocks other users and double cancel", async () => {
      const owner = await createUser("USER", "owner");
      const other = await createUser("USER", "other");
      const event = await createEvent({ totalSeats: 10 });

      const createRes = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${owner.token}`)
        .send({ eventId: event.id, seats: 4 });
      const bookingId = createRes.body.booking?.id ?? 1;

      const forbidden = await request(app)
        .patch(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${other.token}`);
      expect(forbidden.status).toBe(403);

      const cancelled = await request(app)
        .patch(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${owner.token}`);
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.booking.status).toBe("CANCELLED");

      const restoredEvent = await prisma.event.findUnique({
        where: { id: event.id },
      });
      expect(restoredEvent?.availableSeats).toBe(10);

      const doubleCancel = await request(app)
        .patch(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${owner.token}`);
      expect(doubleCancel.status).toBe(409);
    });
  });
});

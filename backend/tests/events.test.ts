import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signToken } from "../src/middleware/auth";

const app = createApp();

async function createUserWithToken(role: "USER" | "ADMIN") {
  const email = `${role.toLowerCase()}-${Date.now()}-${Math.random()}@example.com`;
  const passwordHash = await bcrypt.hash("password123", 10);
  const user = await prisma.user.create({
    data: {
      name: role === "ADMIN" ? "Admin User" : "Regular User",
      email,
      passwordHash,
      role,
    },
  });
  return { user, token: signToken(user) };
}

describe("Events API", () => {
  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("GET /api/events", () => {
    it("lists events ordered by date ascending and supports search query ?q=", async () => {
      await prisma.event.createMany({
        data: [
          {
            code: "JAZZ-01",
            title: "Jazz Night",
            description: "Smooth jazz live",
            venue: "Blue Note Hall",
            category: "concert",
            date: new Date("2027-03-10T19:00:00Z"),
            totalSeats: 100,
            availableSeats: 100,
            priceCents: 2500,
          },
          {
            code: "TECH-01",
            title: "Tech Summit",
            description: "Fullstack conference",
            venue: "Convention Center",
            category: "conference",
            date: new Date("2027-02-01T09:00:00Z"),
            totalSeats: 200,
            availableSeats: 150,
            priceCents: 5000,
          },
        ],
      });

      const allRes = await request(app).get("/api/events");
      expect(allRes.status).toBe(200);
      expect(allRes.body.events).toHaveLength(2);
      expect(allRes.body.events[0].title).toBe("Tech Summit");
      expect(allRes.body.events[1].title).toBe("Jazz Night");

      const searchRes = await request(app).get("/api/events?q=jazz");
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.events).toHaveLength(1);
      expect(searchRes.body.events[0].title).toBe("Jazz Night");
    });
  });

  describe("GET /api/events/:id", () => {
    it("returns event details or 404/400 for missing/invalid id", async () => {
      const created = await prisma.event.create({
        data: {
          code: "ROCK-01",
          title: "Indie Rock Live",
          description: "Evening concert",
          venue: "Arena One",
          category: "concert",
          date: new Date("2027-04-05T20:00:00Z"),
          totalSeats: 80,
          availableSeats: 80,
          priceCents: 1800,
        },
      });

      const okRes = await request(app).get(`/api/events/${created.id}`);
      expect(okRes.status).toBe(200);
      expect(okRes.body.event).toMatchObject({
        id: created.id,
        title: "Indie Rock Live",
        availableSeats: 80,
      });

      const notFound = await request(app).get("/api/events/999999");
      expect(notFound.status).toBe(404);

      const invalidId = await request(app).get("/api/events/abc");
      expect(invalidId.status).toBe(400);
    });
  });

  describe("POST /api/events", () => {
    it("requires ADMIN role (401 unauthenticated, 403 USER, 201 ADMIN)", async () => {
      const payload = {
        code: "SYMP-01",
        title: "Symphony Gala",
        description: "Orchestral showcase",
        venue: "Grand Opera",
        category: "concert",
        date: "2027-05-20T18:30:00.000Z",
        totalSeats: 120,
        priceCents: 4500,
      };

      const unauth = await request(app).post("/api/events").send(payload);
      expect(unauth.status).toBe(401);

      const { token: userToken } = await createUserWithToken("USER");
      const forbidden = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${userToken}`)
        .send(payload);
      expect(forbidden.status).toBe(403);

      const { token: adminToken } = await createUserWithToken("ADMIN");
      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(payload);
      expect(created.status).toBe(201);
      expect(created.body.event).toMatchObject({
        title: "Symphony Gala",
        totalSeats: 120,
        availableSeats: 120,
        priceCents: 4500,
      });
    });

    it("validates required fields and positive seats / non-negative price", async () => {
      const { token: adminToken } = await createUserWithToken("ADMIN");
      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          title: "",
          venue: "Hall",
          date: "invalid-date",
          totalSeats: 0,
          priceCents: -100,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });
  });

  describe("PUT /api/events/:id", () => {
    it("updates event fields for ADMIN and prevents reducing totalSeats below booked seats", async () => {
      const { token: adminToken } = await createUserWithToken("ADMIN");
      const { user } = await createUserWithToken("USER");

      const event = await prisma.event.create({
        data: {
          code: "WORK-01",
          title: "Workshop",
          description: "Original description",
          venue: "Room A",
          category: "conference",
          date: new Date("2027-06-01T10:00:00Z"),
          totalSeats: 10,
          availableSeats: 4,
          priceCents: 1000,
        },
      });

      await prisma.booking.create({
        data: {
          userId: user.id,
          eventId: event.id,
          seats: 6,
          totalPriceCents: 6000,
          status: "CONFIRMED",
        },
      });

      const tooSmall = await request(app)
        .put(`/api/events/${event.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ totalSeats: 5 });
      expect(tooSmall.status).toBe(400);

      const updated = await request(app)
        .put(`/api/events/${event.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          title: "Updated Workshop",
          totalSeats: 15,
          priceCents: 1500,
        });
      expect(updated.status).toBe(200);
      expect(updated.body.event).toMatchObject({
        title: "Updated Workshop",
        totalSeats: 15,
        availableSeats: 9,
        priceCents: 1500,
      });
    });
  });

  describe("DELETE /api/events/:id", () => {
    it("deletes unbooked events for ADMIN and returns 409 when bookings exist", async () => {
      const { token: adminToken } = await createUserWithToken("ADMIN");
      const { user } = await createUserWithToken("USER");

      const emptyEvent = await prisma.event.create({
        data: {
          code: "EMPTY-01",
          title: "Empty Event",
          description: "No bookings",
          venue: "Studio",
          category: "theatre",
          date: new Date("2027-07-01T10:00:00Z"),
          totalSeats: 20,
          availableSeats: 20,
          priceCents: 500,
        },
      });

      const deleted = await request(app)
        .delete(`/api/events/${emptyEvent.id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(deleted.status).toBe(204);

      const bookedEvent = await prisma.event.create({
        data: {
          code: "BOOKED-01",
          title: "Booked Event",
          description: "Has booking",
          venue: "Main Hall",
          category: "concert",
          date: new Date("2027-08-01T10:00:00Z"),
          totalSeats: 20,
          availableSeats: 18,
          priceCents: 1200,
        },
      });

      await prisma.booking.create({
        data: {
          userId: user.id,
          eventId: bookedEvent.id,
          seats: 2,
          totalPriceCents: 2400,
          status: "CONFIRMED",
        },
      });

      const conflict = await request(app)
        .delete(`/api/events/${bookedEvent.id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(conflict.status).toBe(409);
    });
  });
});

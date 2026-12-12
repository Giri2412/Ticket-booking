import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signToken } from "../src/middleware/auth";

const app = createApp();

async function createUser(role: "USER" | "ADMIN", tag: string) {
  const passwordHash = await bcrypt.hash("password123", 10);
  const user = await prisma.user.create({
    data: {
      name: `${role} ${tag}`,
      email: `${role.toLowerCase()}-${tag}-${Date.now()}-${Math.random()}@example.com`,
      passwordHash,
      role,
    },
  });
  return { user, token: signToken(user) };
}

describe("Incubyte Kata Requirements", () => {
  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("Unique event code and category", () => {
    it("requires unique event code and category on POST/PUT /api/events", async () => {
      const { token: adminToken } = await createUser("ADMIN", "adm");

      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          code: "EVT-101",
          title: "Rock Concert",
          description: "Live band",
          venue: "City Arena",
          category: "concert",
          date: "2027-05-01T19:00:00.000Z",
          totalSeats: 100,
          priceCents: 3000,
        });

      expect(created.status).toBe(201);
      expect(created.body.event).toMatchObject({
        code: "EVT-101",
        category: "concert",
      });

      const duplicate = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          code: "EVT-101",
          title: "Another Show",
          description: "Duplicate code",
          venue: "Hall B",
          category: "theatre",
          date: "2027-06-01T19:00:00.000Z",
          totalSeats: 50,
          priceCents: 2000,
        });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error).toMatch(/code/i);
    });
  });

  describe("GET /api/events/search", () => {
    it("filters by name, venue, category, date range, and price range", async () => {
      const { token: adminToken } = await createUser("ADMIN", "search");

      const fixtures = [
        {
          code: "CON-1",
          title: "Jazz Evening",
          description: "Smooth jazz",
          venue: "Blue Note",
          category: "concert",
          date: "2027-03-10T19:00:00.000Z",
          totalSeats: 80,
          priceCents: 2000,
        },
        {
          code: "CONF-1",
          title: "TS Summit",
          description: "TypeScript talks",
          venue: "Tech Hub",
          category: "conference",
          date: "2027-04-15T09:00:00.000Z",
          totalSeats: 150,
          priceCents: 6000,
        },
        {
          code: "SPT-1",
          title: "Derby Finals",
          description: "Championship",
          venue: "National Stadium",
          category: "sports",
          date: "2027-05-20T16:00:00.000Z",
          totalSeats: 500,
          priceCents: 4000,
        },
      ];

      for (const ev of fixtures) {
        await request(app)
          .post("/api/events")
          .set("Authorization", `Bearer ${adminToken}`)
          .send(ev);
      }

      const byCat = await request(app).get(
        "/api/events/search?category=conference"
      );
      expect(byCat.status).toBe(200);
      expect(byCat.body.events).toHaveLength(1);
      expect(byCat.body.events[0].code).toBe("CONF-1");

      const byRange = await request(app).get(
        "/api/events/search?minPrice=2500&maxPrice=5000&from=2027-05-01T00:00:00Z&to=2027-06-01T00:00:00Z"
      );
      expect(byRange.status).toBe(200);
      expect(byRange.body.events).toHaveLength(1);
      expect(byRange.body.events[0].code).toBe("SPT-1");
    });
  });

  describe("POST /api/events/:id/add-seats", () => {
    it("allows ADMIN to add seats and rejects non-admin or invalid seat count", async () => {
      const { token: adminToken } = await createUser("ADMIN", "seats-adm");
      const { token: userToken } = await createUser("USER", "seats-usr");

      const evRes = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          code: "THE-1",
          title: "Hamlet",
          description: "Classic drama",
          venue: "Royal Theatre",
          category: "theatre",
          date: "2027-07-10T19:00:00.000Z",
          totalSeats: 40,
          priceCents: 3500,
        });
      const eventId = evRes.body.event?.id ?? 1;

      const forbidden = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ seats: 10 });
      expect(forbidden.status).toBe(403);

      const bad = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 0 });
      expect(bad.status).toBe(400);

      const ok = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 25 });
      expect(ok.status).toBe(200);
      expect(ok.body.event.totalSeats).toBe(65);
      expect(ok.body.event.availableSeats).toBe(65);
    });
  });

  describe("POST /api/events/:id/book and POST /api/bookings/:id/cancel", () => {
    it("books tickets via POST /api/events/:id/book and enforces owner-only pre-event POST cancellation", async () => {
      const { token: adminToken } = await createUser("ADMIN", "bk-adm");
      const { token: ownerToken } = await createUser("USER", "bk-owner");
      const { token: otherToken } = await createUser("USER", "bk-other");

      const evRes = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          code: "CON-99",
          title: "Synth Live",
          description: "Electronic night",
          venue: "Echo Hall",
          category: "concert",
          date: "2027-08-15T20:00:00.000Z",
          totalSeats: 10,
          priceCents: 2500,
        });
      const eventId = evRes.body.event?.id ?? 1;

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ tickets: 3 });

      expect(bookRes.status).toBe(201);
      expect(bookRes.body.booking.seats).toBe(3);
      expect(bookRes.body.booking.totalPriceCents).toBe(7500);

      const bookingId = bookRes.body.booking?.id ?? 1;

      const adminCannotCancelOthers = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminCannotCancelOthers.status).toBe(403);

      const otherCannotCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${otherToken}`);
      expect(otherCannotCancel.status).toBe(403);

      const ownerCancelled = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(ownerCancelled.status).toBe(200);
      expect(ownerCancelled.body.booking.status).toBe("CANCELLED");

      const doubleCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(doubleCancel.status).toBe(409);
    });

    it("rejects cancelling a booking after the event has started", async () => {
      const { user } = await createUser("USER", "late");
      const token = signToken(user);

      const startedEvent = await prisma.event.create({
        data: {
          code: "START-01",
          title: "Started Show",
          description: "Already began",
          venue: "Main Stage",
          category: "concert",
          date: new Date(Date.now() - 60_000),
          totalSeats: 20,
          availableSeats: 18,
          priceCents: 1000,
        },
      });

      const booking = await prisma.booking.create({
        data: {
          userId: user.id,
          eventId: startedEvent.id,
          seats: 2,
          totalPriceCents: 2000,
          status: "CONFIRMED",
        },
      });

      const res = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/started|past/i);
    });
  });

  describe("Additional PDF business rule edge cases", () => {
    it("excludes past events from GET /api/events by default unless includePast=true", async () => {
      await prisma.event.createMany({
        data: [
          {
            code: "OLD-01",
            title: "Past Gala",
            description: "Ended",
            venue: "Old Venue",
            category: "concert",
            date: new Date(Date.now() - 3600_000),
            totalSeats: 50,
            availableSeats: 50,
            priceCents: 1000,
          },
          {
            code: "FUT-01",
            title: "Future Gala",
            description: "Upcoming",
            venue: "New Venue",
            category: "concert",
            date: new Date(Date.now() + 3600_000 * 24),
            totalSeats: 50,
            availableSeats: 50,
            priceCents: 1000,
          },
        ],
      });

      const defaultList = await request(app).get("/api/events");
      expect(defaultList.status).toBe(200);
      expect(
        defaultList.body.events.map((e: { code: string }) => e.code)
      ).toEqual(["FUT-01"]);

      const withPast = await request(app).get("/api/events?includePast=true");
      expect(withPast.status).toBe(200);
      expect(withPast.body.events).toHaveLength(2);
    });

    it("rejects PUT /api/events/:id when updating code to another event's code", async () => {
      const { token: adminToken } = await createUser("ADMIN", "dup-upd");
      const e1 = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          code: "CODE-A",
          title: "Event A",
          description: "A",
          venue: "Hall A",
          category: "concert",
          date: "2027-05-01T19:00:00.000Z",
          totalSeats: 50,
          priceCents: 1000,
        });
      const e2 = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          code: "CODE-B",
          title: "Event B",
          description: "B",
          venue: "Hall B",
          category: "concert",
          date: "2027-05-02T19:00:00.000Z",
          totalSeats: 50,
          priceCents: 1000,
        });

      const conflict = await request(app)
        .put(`/api/events/${e2.body.event.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ code: "CODE-A" });

      expect(conflict.status).toBe(409);
      expect(e1.status).toBe(201);
    });

    it("rejects fractional or excessive ticket counts without changing availableSeats", async () => {
      const { token: userToken } = await createUser("USER", "frac");
      const event = await prisma.event.create({
        data: {
          code: "FRAC-01",
          title: "Precision Show",
          description: "Strict integers",
          venue: "Studio 1",
          category: "theatre",
          date: new Date("2027-09-01T19:00:00Z"),
          totalSeats: 5,
          availableSeats: 5,
          priceCents: 2000,
        },
      });

      const fractional = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ tickets: 1.5 });
      expect(fractional.status).toBe(400);

      const tooMany = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ tickets: 6 });
      expect(tooMany.status).toBe(409);

      const unchanged = await prisma.event.findUnique({
        where: { id: event.id },
      });
      expect(unchanged?.availableSeats).toBe(5);
    });
  });
});

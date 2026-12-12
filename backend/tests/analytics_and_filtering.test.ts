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
      email: `${role.toLowerCase()}-${tag}-${Date.now()}@example.com`,
      passwordHash,
      role,
    },
  });
  return { user, token: signToken(user) };
}

describe("Analytics, Filtering & Ticket Receipt API", () => {
  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("supports sorting, availableOnly filtering, and pagination on GET /api/events", async () => {
    await prisma.event.createMany({
      data: [
        {
          code: "SOLD-01",
          title: "Sold Out Show",
          description: "Full house",
          venue: "Arena A",
          category: "concert",
          date: new Date("2027-03-01T19:00:00Z"),
          totalSeats: 10,
          availableSeats: 0,
          priceCents: 9900,
        },
        {
          code: "BUD-01",
          title: "Budget Meetup",
          description: "Affordable",
          venue: "Hall B",
          category: "conference",
          date: new Date("2027-04-01T19:00:00Z"),
          totalSeats: 50,
          availableSeats: 20,
          priceCents: 1000,
        },
        {
          code: "VIP-01",
          title: "VIP Gala",
          description: "Premium",
          venue: "Grand Ballroom",
          category: "theatre",
          date: new Date("2027-05-01T19:00:00Z"),
          totalSeats: 50,
          availableSeats: 25,
          priceCents: 7500,
        },
        {
          code: "STD-01",
          title: "Standard Concert",
          description: "Live music",
          venue: "Stage C",
          category: "concert",
          date: new Date("2027-06-01T19:00:00Z"),
          totalSeats: 50,
          availableSeats: 40,
          priceCents: 3500,
        },
      ],
    });

    const page1 = await request(app).get(
      "/api/events?availableOnly=true&sort=price_desc&page=1&limit=2"
    );
    expect(page1.status).toBe(200);
    expect(page1.body.events.map((e: { title: string }) => e.title)).toEqual([
      "VIP Gala",
      "Standard Concert",
    ]);
    expect(page1.body.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });

    const page2 = await request(app).get(
      "/api/events?availableOnly=true&sort=price_desc&page=2&limit=2"
    );
    expect(page2.status).toBe(200);
    expect(page2.body.events.map((e: { title: string }) => e.title)).toEqual([
      "Budget Meetup",
    ]);
  });

  it("returns admin booking analytics on GET /api/bookings/stats", async () => {
    const user = await createUser("USER", "buyer");
    const admin = await createUser("ADMIN", "owner");

    const ev1 = await prisma.event.create({
      data: {
        code: "STAT-01",
        title: "Event One",
        description: "Desc",
        venue: "Venue 1",
        category: "concert",
        date: new Date("2027-07-01T18:00:00Z"),
        totalSeats: 100,
        availableSeats: 100,
        priceCents: 2000,
      },
    });

    const b1 = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ eventId: ev1.id, seats: 3 });
    const b2 = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ eventId: ev1.id, seats: 2 });

    await request(app)
      .patch(`/api/bookings/${b2.body.booking.id}/cancel`)
      .set("Authorization", `Bearer ${user.token}`);

    const forbidden = await request(app)
      .get("/api/bookings/stats")
      .set("Authorization", `Bearer ${user.token}`);
    expect(forbidden.status).toBe(403);

    const stats = await request(app)
      .get("/api/bookings/stats")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(stats.status).toBe(200);
    expect(stats.body.stats).toEqual({
      totalEvents: 1,
      totalBookings: 2,
      confirmedBookings: 1,
      cancelledBookings: 1,
      seatsSold: 3,
      totalRevenueCents: 6000,
    });
    expect(b1.status).toBe(201);
  });

  it("returns booking ticket receipt with referenceCode on GET /api/bookings/:id", async () => {
    const owner = await createUser("USER", "u1");
    const other = await createUser("USER", "u2");

    const ev = await prisma.event.create({
      data: {
        code: "RCPT-01",
        title: "Receipt Concert",
        description: "With ticket pass",
        venue: "Hall X",
        category: "concert",
        date: new Date("2027-08-01T18:00:00Z"),
        totalSeats: 30,
        availableSeats: 30,
        priceCents: 1500,
      },
    });

    const created = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ eventId: ev.id, seats: 2 });
    const bookingId = created.body.booking.id;

    const forbidden = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${other.token}`);
    expect(forbidden.status).toBe(403);

    const receipt = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${owner.token}`);
    expect(receipt.status).toBe(200);
    expect(receipt.body.booking.referenceCode).toBe(
      `TKT-${String(bookingId).padStart(6, "0")}`
    );
    expect(receipt.body.booking.event.title).toBe("Receipt Concert");
    expect(receipt.body.booking.user.passwordHash).toBeUndefined();
  });
});

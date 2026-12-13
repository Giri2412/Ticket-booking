import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signToken } from "../src/middleware/auth";

const app = createApp();

async function createUser(tag: string) {
  const passwordHash = await bcrypt.hash("password123", 10);
  const user = await prisma.user.create({
    data: {
      name: `Buyer ${tag}`,
      email: `buyer-${tag}-${Date.now()}@example.com`,
      passwordHash,
      role: "USER",
    },
  });
  return { user, token: signToken(user) };
}

describe("Payments, QR/Card Methods & Coupons", () => {
  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.coupon.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("creates a signed QR_UPI payment intent and applies valid coupon discount", async () => {
    const { token } = await createUser("qr");
    const event = await prisma.event.create({
      data: {
        code: "PAY-101",
        title: "QR Gala",
        description: "Test",
        venue: "Main Hall",
        category: "concert",
        date: new Date("2027-09-01T19:00:00Z"),
        totalSeats: 50,
        availableSeats: 50,
        priceCents: 2000,
      },
    });

    await prisma.coupon.create({
      data: {
        code: "WELCOME10",
        discountType: "PERCENT",
        value: 10,
        maxUses: 5,
        active: true,
      },
    });

    const intentRes = await request(app)
      .post("/api/payments/create-intent")
      .set("Authorization", `Bearer ${token}`)
      .send({
        eventId: event.id,
        tickets: 2,
        paymentMethod: "QR_UPI",
        couponCode: "WELCOME10",
      });

    expect(intentRes.status).toBe(200);
    expect(intentRes.body.intent).toMatchObject({
      subtotalCents: 4000,
      discountCents: 400,
      finalAmountCents: 3600,
      paymentMethod: "QR_UPI",
      couponCode: "WELCOME10",
    });
    expect(intentRes.body.intent.upiUri).toContain("upi://pay?");
    expect(intentRes.body.intent.upiUri).toContain("cu=INR");
    expect(intentRes.body.intent.intentToken).toEqual(expect.any(String));

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        tickets: 2,
        intentToken: intentRes.body.intent.intentToken,
      });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking).toMatchObject({
      totalPriceCents: 3600,
      discountCents: 400,
      couponCode: "WELCOME10",
      paymentMethod: "QR_UPI",
      paymentBrand: "UPI",
      paymentStatus: "PAID",
    });

    const usedCoupon = await prisma.coupon.findUnique({
      where: { code: "WELCOME10" },
    });
    expect(usedCoupon?.usedCount).toBe(1);
  });

  it("detects Visa, RuPay, and Mastercard and rejects invalid card numbers without booking", async () => {
    const { token } = await createUser("card");
    const event = await prisma.event.create({
      data: {
        code: "CARD-101",
        title: "Card Show",
        description: "Test",
        venue: "Arena",
        category: "concert",
        date: new Date("2027-09-10T19:00:00Z"),
        totalSeats: 30,
        availableSeats: 30,
        priceCents: 2500,
      },
    });

    const intentRes = await request(app)
      .post("/api/payments/create-intent")
      .set("Authorization", `Bearer ${token}`)
      .send({
        eventId: event.id,
        tickets: 1,
        paymentMethod: "CARD",
      });
    expect(intentRes.status).toBe(200);
    const intentToken = intentRes.body.intent.intentToken;

    const badCard = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        tickets: 1,
        intentToken,
        card: {
          number: "4111111111111112",
          expiry: "12/29",
          cvv: "123",
          holderName: "Alice",
        },
      });
    expect(badCard.status).toBe(400);

    const rupayOk = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        tickets: 1,
        intentToken,
        card: {
          number: "6070940000000009",
          expiry: "12/29",
          cvv: "123",
          holderName: "Alice",
        },
      });
    expect(rupayOk.status).toBe(201);
    expect(rupayOk.body.booking).toMatchObject({
      paymentMethod: "CARD",
      paymentBrand: "RUPAY",
      cardLast4: "0009",
      paymentStatus: "PAID",
    });

    const visaIntent = await request(app)
      .post("/api/payments/create-intent")
      .set("Authorization", `Bearer ${token}`)
      .send({ eventId: event.id, tickets: 1, paymentMethod: "CARD" });
    const visaOk = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        tickets: 1,
        intentToken: visaIntent.body.intent.intentToken,
        card: {
          number: "4111111111111111",
          expiry: "12/29",
          cvv: "123",
          holderName: "Alice",
        },
      });
    expect(visaOk.status).toBe(201);
    expect(visaOk.body.booking).toMatchObject({
      paymentBrand: "VISA",
      cardLast4: "1111",
    });

    const mcIntent = await request(app)
      .post("/api/payments/create-intent")
      .set("Authorization", `Bearer ${token}`)
      .send({ eventId: event.id, tickets: 1, paymentMethod: "CARD" });
    const mcOk = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        tickets: 1,
        intentToken: mcIntent.body.intent.intentToken,
        card: {
          number: "5500000000000004",
          expiry: "12/29",
          cvv: "123",
          holderName: "Alice",
        },
      });
    expect(mcOk.status).toBe(201);
    expect(mcOk.body.booking).toMatchObject({
      paymentBrand: "MASTERCARD",
      cardLast4: "0004",
    });

    const evAfter = await prisma.event.findUnique({ where: { id: event.id } });
    expect(evAfter?.availableSeats).toBe(27);
  });

  it("rejects tampered payment intent tokens with 400", async () => {
    const { token } = await createUser("tamper");
    const event = await prisma.event.create({
      data: {
        code: "TMP-01",
        title: "Secure Show",
        description: "Test",
        venue: "Hall",
        category: "theatre",
        date: new Date("2027-09-20T19:00:00Z"),
        totalSeats: 10,
        availableSeats: 10,
        priceCents: 1500,
      },
    });

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        tickets: 1,
        intentToken: "tampered.token.value",
      });
    expect(res.status).toBe(400);
  });

  it("validates UPI_ID collect requests and rejects malformed UPI IDs", async () => {
    const { token } = await createUser("upi");
    const event = await prisma.event.create({
      data: {
        code: "UPI-01",
        title: "UPI Concert",
        description: "Test",
        venue: "Arena",
        category: "concert",
        date: new Date("2027-10-05T19:00:00Z"),
        totalSeats: 20,
        availableSeats: 20,
        priceCents: 1800,
      },
    });

    const intentRes = await request(app)
      .post("/api/payments/create-intent")
      .set("Authorization", `Bearer ${token}`)
      .send({
        eventId: event.id,
        tickets: 2,
        paymentMethod: "UPI_ID",
        upiId: "giri@okaxis",
      });

    expect(intentRes.status).toBe(200);
    expect(intentRes.body.intent).toMatchObject({
      paymentMethod: "UPI_ID",
      upiId: "giri@okaxis",
      finalAmountCents: 3600,
    });

    const badUpi = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        tickets: 2,
        intentToken: intentRes.body.intent.intentToken,
        upiId: "invalid-upi",
      });
    expect(badUpi.status).toBe(400);

    const okUpi = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        tickets: 2,
        intentToken: intentRes.body.intent.intentToken,
        upiId: "giri@okaxis",
      });
    expect(okUpi.status).toBe(201);
    expect(okUpi.body.booking).toMatchObject({
      paymentMethod: "UPI_ID",
      paymentBrand: "UPI",
      paymentStatus: "PAID",
    });
  });
});

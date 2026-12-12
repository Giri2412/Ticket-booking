import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";

const app = createApp();

describe("Auth API", () => {
  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("POST /api/auth/register", () => {
    it("registers a new user, hashes password, returns token and omits passwordHash", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Alice",
        email: "alice@example.com",
        password: "password123",
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({
        name: "Alice",
        email: "alice@example.com",
        role: "USER",
      });
      expect(res.body.user.id).toEqual(expect.any(Number));
      expect(res.body.user.passwordHash).toBeUndefined();

      const dbUser = await prisma.user.findUnique({
        where: { email: "alice@example.com" },
      });
      expect(dbUser).not.toBeNull();
      expect(dbUser?.passwordHash).not.toBe("password123");
    });

    it("ignores client-supplied role and always creates USER", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Bob",
        email: "bob@example.com",
        password: "password123",
        role: "ADMIN",
      });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe("USER");
    });

    it("rejects duplicate email with 409", async () => {
      await request(app).post("/api/auth/register").send({
        name: "Alice",
        email: "alice@example.com",
        password: "password123",
      });

      const res = await request(app).post("/api/auth/register").send({
        name: "Alice Two",
        email: "ALICE@example.com",
        password: "password123",
      });

      expect(res.status).toBe(409);
      expect(res.body.error).toBeTruthy();
    });

    it("rejects invalid email or short password with 400", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Alice",
        email: "not-an-email",
        password: "123",
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it("rejects excessively long passwords (> 128 chars) with 400", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Alice",
        email: "longpw@example.com",
        password: "a".repeat(129),
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/128/);
    });
  });

  describe("POST /api/auth/login", () => {
    beforeEach(async () => {
      await request(app).post("/api/auth/register").send({
        name: "Alice",
        email: "alice@example.com",
        password: "password123",
      });
    });

    it("authenticates valid credentials and returns JWT token", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "alice@example.com",
        password: "password123",
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({
        name: "Alice",
        email: "alice@example.com",
        role: "USER",
      });
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it("rejects wrong password with 401", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "alice@example.com",
        password: "wrong-password",
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBeTruthy();
    });

    it("rejects missing credentials with 400", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "",
        password: "",
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });
  });

  describe("GET /api/auth/me", () => {
    it("returns 401 when Authorization header is missing or invalid", async () => {
      const missing = await request(app).get("/api/auth/me");
      expect(missing.status).toBe(401);

      const invalid = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer invalid.token.here");
      expect(invalid.status).toBe(401);
    });

    it("returns current user profile for a valid token", async () => {
      const registerRes = await request(app).post("/api/auth/register").send({
        name: "Alice",
        email: "alice@example.com",
        password: "password123",
      });

      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${registerRes.body.token}`);

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        name: "Alice",
        email: "alice@example.com",
        role: "USER",
      });
      expect(res.body.user.passwordHash).toBeUndefined();
    });
  });
});

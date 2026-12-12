import { Router, Response } from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";
import {
  AuthenticatedRequest,
  USER_PUBLIC_SELECT,
  requireAuth,
  signToken,
} from "../middleware/auth";
import { asyncHandler } from "../utils/asyncHandler";

export const authRouter = Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

authRouter.post(
  "/register",
  asyncHandler(async (req, res: Response) => {
    const rawName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const rawEmail =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!rawName || !EMAIL_REGEX.test(rawEmail) || password.length < 6) {
      res.status(400).json({
        error: "Valid name, email, and password (min 6 characters) are required",
      });
      return;
    }

    const existing = await prisma.user.findUnique({ where: { email: rawEmail } });
    if (existing) {
      res.status(409).json({ error: "Email is already registered" });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name: rawName,
        email: rawEmail,
        passwordHash,
        role: "USER",
      },
      select: USER_PUBLIC_SELECT,
    });

    const token = signToken(user);
    res.status(201).json({ user, token });
  })
);

authRouter.post(
  "/login",
  asyncHandler(async (req, res: Response) => {
    const email =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required" });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
    const token = signToken(safeUser);
    res.status(200).json({ user: safeUser, token });
  })
);

authRouter.get(
  "/me",
  requireAuth,
  (req: AuthenticatedRequest, res: Response) => {
    res.status(200).json({ user: req.user });
  }
);

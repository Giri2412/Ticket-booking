import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";
import { USER_PUBLIC_SELECT, signToken } from "../middleware/auth";
import { HttpError } from "../utils/httpError";
import { readTrimmedString } from "../utils/validation";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function registerUser(body: Record<string, unknown>) {
  const name = readTrimmedString(body?.name);
  const email = readTrimmedString(body?.email).toLowerCase();
  const password = typeof body?.password === "string" ? body.password : "";

  if (
    !name ||
    !EMAIL_REGEX.test(email) ||
    password.length < 6 ||
    password.length > 128
  ) {
    throw new HttpError(
      400,
      "Valid name, email, and password (6-128 characters) are required"
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new HttpError(409, "Email is already registered");
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role: "USER",
    },
    select: USER_PUBLIC_SELECT,
  });

  const token = signToken(user);
  return { user, token };
}

export async function authenticateUser(body: Record<string, unknown>) {
  const email = readTrimmedString(body?.email).toLowerCase();
  const password = typeof body?.password === "string" ? body.password : "";

  if (!email || !password) {
    throw new HttpError(400, "Email and password are required");
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new HttpError(401, "Invalid email or password");
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new HttpError(401, "Invalid email or password");
  }

  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  const token = signToken(safeUser);
  return { user: safeUser, token };
}

import { Router, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import {
  AuthenticatedRequest,
  requireAdmin,
  requireAuth,
} from "../middleware/auth";
import { bookEventSeats } from "../services/bookingService";
import { asyncHandler } from "../utils/asyncHandler";
import { HttpError } from "../utils/httpError";
import { parsePositiveIntId, readTrimmedString } from "../utils/validation";

export const eventsRouter = Router();

async function queryEvents(query: Record<string, unknown>) {
  const q = readTrimmedString(query.q);
  const category = readTrimmedString(query.category).toLowerCase();
  const availableOnly = query.availableOnly === "true";
  const upcomingOnly = query.upcoming === "true";
  const sort = readTrimmedString(query.sort);
  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 20);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 20;

  const fromStr = readTrimmedString(query.from);
  const toStr = readTrimmedString(query.to);
  const fromDate = fromStr ? new Date(fromStr) : null;
  const toDate = toStr ? new Date(toStr) : null;
  if (
    (fromDate && Number.isNaN(fromDate.getTime())) ||
    (toDate && Number.isNaN(toDate.getTime()))
  ) {
    throw new HttpError(400, "Invalid date range filter");
  }

  const minPriceRaw = readTrimmedString(query.minPrice);
  const maxPriceRaw = readTrimmedString(query.maxPrice);
  const minPrice = minPriceRaw !== "" ? Number(minPriceRaw) : null;
  const maxPrice = maxPriceRaw !== "" ? Number(maxPriceRaw) : null;
  if (
    (minPrice !== null && (!Number.isFinite(minPrice) || minPrice < 0)) ||
    (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice < 0))
  ) {
    throw new HttpError(400, "Invalid price range filter");
  }

  const dateFilter: Prisma.DateTimeFilter = {};
  if (fromDate) dateFilter.gte = fromDate;
  if (toDate) dateFilter.lte = toDate;
  if (upcomingOnly) {
    const now = new Date();
    dateFilter.gt =
      dateFilter.gt && dateFilter.gt > now ? dateFilter.gt : now;
  }

  const priceFilter: Prisma.IntFilter = {};
  if (minPrice !== null) priceFilter.gte = Math.round(minPrice);
  if (maxPrice !== null) priceFilter.lte = Math.round(maxPrice);

  const where: Prisma.EventWhereInput = {
    ...(q
      ? {
          OR: [
            { title: { contains: q } },
            { venue: { contains: q } },
            { description: { contains: q } },
            { code: { contains: q } },
          ],
        }
      : {}),
    ...(category ? { category } : {}),
    ...(availableOnly ? { availableSeats: { gt: 0 } } : {}),
    ...(Object.keys(dateFilter).length > 0 ? { date: dateFilter } : {}),
    ...(Object.keys(priceFilter).length > 0 ? { priceCents: priceFilter } : {}),
  };

  const orderBy =
    sort === "price_asc"
      ? ({ priceCents: "asc" } as const)
      : sort === "price_desc"
        ? ({ priceCents: "desc" } as const)
        : sort === "date_desc"
          ? ({ date: "desc" } as const)
          : ({ date: "asc" } as const);

  const [events, total] = await Promise.all([
    prisma.event.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.event.count({ where }),
  ]);

  return {
    events,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

eventsRouter.get(
  "/",
  asyncHandler(async (req, res: Response) => {
    const result = await queryEvents(req.query);
    res.status(200).json(result);
  })
);

eventsRouter.get(
  "/search",
  asyncHandler(async (req, res: Response) => {
    const result = await queryEvents(req.query);
    res.status(200).json(result);
  })
);

eventsRouter.get(
  "/:id",
  asyncHandler(async (req, res: Response) => {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid event id" });
      return;
    }

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) {
      res.status(404).json({ error: "Event not found" });
      return;
    }

    res.status(200).json({ event });
  })
);

eventsRouter.post(
  "/",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const code = readTrimmedString(req.body?.code).toUpperCase();
    const title = readTrimmedString(req.body?.title);
    const description = readTrimmedString(req.body?.description);
    const venue = readTrimmedString(req.body?.venue);
    const category =
      readTrimmedString(req.body?.category).toLowerCase() || "concert";
    const rawDate =
      typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const totalSeats = Number(req.body?.totalSeats);
    const priceCents = Number(req.body?.priceCents);

    if (
      !code ||
      !title ||
      !venue ||
      !parsedDate ||
      Number.isNaN(parsedDate.getTime()) ||
      !Number.isInteger(totalSeats) ||
      totalSeats <= 0 ||
      !Number.isInteger(priceCents) ||
      priceCents < 0
    ) {
      res.status(400).json({
        error:
          "Valid code, title, venue, date, positive integer totalSeats, and non-negative integer priceCents are required",
      });
      return;
    }

    const existingCode = await prisma.event.findUnique({ where: { code } });
    if (existingCode) {
      res.status(409).json({ error: `Event code '${code}' already exists` });
      return;
    }

    const event = await prisma.event.create({
      data: {
        code,
        title,
        description,
        venue,
        category,
        date: parsedDate,
        totalSeats,
        availableSeats: totalSeats,
        priceCents,
      },
    });

    res.status(201).json({ event });
  })
);

eventsRouter.put(
  "/:id",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid event id" });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.event.findUnique({ where: { id } });
      if (!existing) {
        throw new HttpError(404, "Event not found");
      }

      const bookedSeats = existing.totalSeats - existing.availableSeats;
      const data: Prisma.EventUpdateInput = {};

      if (req.body?.code !== undefined) {
        const code = readTrimmedString(req.body.code).toUpperCase();
        if (!code) throw new HttpError(400, "Event code cannot be empty");
        const conflict = await tx.event.findFirst({
          where: { code, id: { not: id } },
        });
        if (conflict) {
          throw new HttpError(409, `Event code '${code}' already exists`);
        }
        data.code = code;
      }

      if (req.body?.category !== undefined) {
        const category = readTrimmedString(req.body.category).toLowerCase();
        if (!category) throw new HttpError(400, "Category cannot be empty");
        data.category = category;
      }

      if (req.body?.title !== undefined) {
        const title = readTrimmedString(req.body.title);
        if (!title) throw new HttpError(400, "Title cannot be empty");
        data.title = title;
      }

      if (req.body?.description !== undefined) {
        if (typeof req.body.description !== "string") {
          throw new HttpError(400, "Description must be a string");
        }
        data.description = req.body.description.trim();
      }

      if (req.body?.venue !== undefined) {
        const venue = readTrimmedString(req.body.venue);
        if (!venue) throw new HttpError(400, "Venue cannot be empty");
        data.venue = venue;
      }

      if (req.body?.date !== undefined) {
        const rawDate =
          typeof req.body.date === "string" ? req.body.date.trim() : "";
        const parsedDate = rawDate ? new Date(rawDate) : null;
        if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
          throw new HttpError(400, "Invalid event date");
        }
        data.date = parsedDate;
      }

      if (req.body?.priceCents !== undefined) {
        const priceCents = Number(req.body.priceCents);
        if (!Number.isInteger(priceCents) || priceCents < 0) {
          throw new HttpError(
            400,
            "priceCents must be a non-negative integer"
          );
        }
        data.priceCents = priceCents;
      }

      if (req.body?.totalSeats !== undefined) {
        const totalSeats = Number(req.body.totalSeats);
        if (!Number.isInteger(totalSeats) || totalSeats <= 0) {
          throw new HttpError(400, "totalSeats must be a positive integer");
        }
        if (totalSeats < bookedSeats) {
          throw new HttpError(
            400,
            `totalSeats cannot be less than already booked seats (${bookedSeats})`
          );
        }
        data.totalSeats = totalSeats;
        data.availableSeats = totalSeats - bookedSeats;
      }

      return tx.event.update({
        where: { id },
        data,
      });
    });

    res.status(200).json({ event: updated });
  })
);

eventsRouter.post(
  "/:id/add-seats",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = parsePositiveIntId(req.params.id);
    const seats = Number(req.body?.seats);

    if (!id) {
      res.status(400).json({ error: "Invalid event id" });
      return;
    }

    if (!Number.isInteger(seats) || seats <= 0) {
      res
        .status(400)
        .json({ error: "seats must be a positive whole number" });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.event.findUnique({ where: { id } });
      if (!existing) {
        throw new HttpError(404, "Event not found");
      }

      return tx.event.update({
        where: { id },
        data: {
          totalSeats: { increment: seats },
          availableSeats: { increment: seats },
        },
      });
    });

    res.status(200).json({ event: updated });
  })
);

eventsRouter.post(
  "/:id/book",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const eventId = parsePositiveIntId(req.params.id);
    if (!eventId) {
      res.status(400).json({ error: "Invalid event id" });
      return;
    }

    const tickets = Number(req.body?.tickets ?? req.body?.seats);
    const booking = await bookEventSeats(req.user!.id, eventId, tickets);
    res.status(201).json({ booking });
  })
);

eventsRouter.delete(
  "/:id",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid event id" });
      return;
    }

    const existing = await prisma.event.findUnique({
      where: { id },
      include: { _count: { select: { bookings: true } } },
    });

    if (!existing) {
      res.status(404).json({ error: "Event not found" });
      return;
    }

    if (existing._count.bookings > 0) {
      res
        .status(409)
        .json({ error: "Cannot delete event with existing booking history" });
      return;
    }

    await prisma.event.delete({ where: { id } });
    res.status(204).send();
  })
);

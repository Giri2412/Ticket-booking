import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/asyncHandler";
import { HttpError } from "../utils/httpError";
import { parsePositiveIntId, readTrimmedString } from "../utils/validation";

export const eventsRouter = Router();

eventsRouter.get(
  "/",
  asyncHandler(async (req, res: Response) => {
    const q = readTrimmedString(req.query.q);
    const availableOnly = req.query.availableOnly === "true";
    const sort = readTrimmedString(req.query.sort);
    const rawPage = Number(req.query.page ?? 1);
    const rawLimit = Number(req.query.limit ?? 20);
    const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
    const limit =
      Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 20;

    const where = {
      ...(q
        ? {
            OR: [
              { title: { contains: q } },
              { venue: { contains: q } },
              { description: { contains: q } },
            ],
          }
        : {}),
      ...(availableOnly ? { availableSeats: { gt: 0 } } : {}),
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

    res.status(200).json({
      events,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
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
    const title = readTrimmedString(req.body?.title);
    const description = readTrimmedString(req.body?.description);
    const venue = readTrimmedString(req.body?.venue);
    const rawDate =
      typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const totalSeats = Number(req.body?.totalSeats);
    const priceCents = Number(req.body?.priceCents);

    if (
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
          "Valid title, venue, date, positive integer totalSeats, and non-negative integer priceCents are required",
      });
      return;
    }

    const event = await prisma.event.create({
      data: {
        title,
        description,
        venue,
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
      const data: {
        title?: string;
        description?: string;
        venue?: string;
        date?: Date;
        totalSeats?: number;
        availableSeats?: number;
        priceCents?: number;
      } = {};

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

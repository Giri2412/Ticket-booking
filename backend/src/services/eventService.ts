import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { HttpError } from "../utils/httpError";
import { readTrimmedString } from "../utils/validation";

export async function queryEvents(query: Record<string, unknown>) {
  const q = readTrimmedString(query.q);
  const category = readTrimmedString(query.category).toLowerCase();
  const availableOnly = query.availableOnly === "true";
  const includePast = query.includePast === "true";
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
  if (!includePast && !fromDate) {
    dateFilter.gt = new Date();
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

export async function getEventById(id: number) {
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    throw new HttpError(404, "Event not found");
  }
  return event;
}

export async function createEventRecord(body: Record<string, unknown>) {
  const code = readTrimmedString(body?.code).toUpperCase();
  const title = readTrimmedString(body?.title);
  const description = readTrimmedString(body?.description);
  const venue = readTrimmedString(body?.venue);
  const category =
    readTrimmedString(body?.category).toLowerCase() || "concert";
  const rawDate = typeof body?.date === "string" ? body.date.trim() : "";
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const totalSeats = Number(body?.totalSeats);
  const priceCents = Number(body?.priceCents);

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
    throw new HttpError(
      400,
      "Valid code, title, venue, date, positive integer totalSeats, and non-negative integer priceCents are required"
    );
  }

  const existingCode = await prisma.event.findUnique({ where: { code } });
  if (existingCode) {
    throw new HttpError(409, `Event code '${code}' already exists`);
  }

  return prisma.event.create({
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
}

export async function updateEventRecord(
  id: number,
  body: Record<string, unknown>
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.event.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, "Event not found");
    }

    const bookedSeats = existing.totalSeats - existing.availableSeats;
    const data: Prisma.EventUpdateInput = {};

    if (body?.code !== undefined) {
      const code = readTrimmedString(body.code).toUpperCase();
      if (!code) throw new HttpError(400, "Event code cannot be empty");
      const conflict = await tx.event.findFirst({
        where: { code, id: { not: id } },
      });
      if (conflict) {
        throw new HttpError(409, `Event code '${code}' already exists`);
      }
      data.code = code;
    }

    if (body?.category !== undefined) {
      const category = readTrimmedString(body.category).toLowerCase();
      if (!category) throw new HttpError(400, "Category cannot be empty");
      data.category = category;
    }

    if (body?.title !== undefined) {
      const title = readTrimmedString(body.title);
      if (!title) throw new HttpError(400, "Title cannot be empty");
      data.title = title;
    }

    if (body?.description !== undefined) {
      if (typeof body.description !== "string") {
        throw new HttpError(400, "Description must be a string");
      }
      data.description = body.description.trim();
    }

    if (body?.venue !== undefined) {
      const venue = readTrimmedString(body.venue);
      if (!venue) throw new HttpError(400, "Venue cannot be empty");
      data.venue = venue;
    }

    if (body?.date !== undefined) {
      const rawDate = typeof body.date === "string" ? body.date.trim() : "";
      const parsedDate = rawDate ? new Date(rawDate) : null;
      if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
        throw new HttpError(400, "Invalid event date");
      }
      data.date = parsedDate;
    }

    if (body?.priceCents !== undefined) {
      const priceCents = Number(body.priceCents);
      if (!Number.isInteger(priceCents) || priceCents < 0) {
        throw new HttpError(400, "priceCents must be a non-negative integer");
      }
      data.priceCents = priceCents;
    }

    if (body?.totalSeats !== undefined) {
      const totalSeats = Number(body.totalSeats);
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
}

export async function addEventSeats(id: number, seats: number) {
  if (!Number.isInteger(seats) || seats <= 0) {
    throw new HttpError(400, "seats must be a positive whole number");
  }

  return prisma.$transaction(async (tx) => {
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
}

export async function deleteEventRecord(id: number) {
  const existing = await prisma.event.findUnique({
    where: { id },
    include: { _count: { select: { bookings: true } } },
  });

  if (!existing) {
    throw new HttpError(404, "Event not found");
  }

  if (existing._count.bookings > 0) {
    throw new HttpError(
      409,
      "Cannot delete event with existing booking history"
    );
  }

  await prisma.event.delete({ where: { id } });
}

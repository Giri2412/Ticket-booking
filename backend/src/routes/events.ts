import { Router, Response } from "express";
import {
  AuthenticatedRequest,
  requireAdmin,
  requireAuth,
} from "../middleware/auth";
import { bookEventSeats } from "../services/bookingService";
import {
  addEventSeats,
  createEventRecord,
  deleteEventRecord,
  getEventById,
  queryEvents,
  updateEventRecord,
} from "../services/eventService";
import { asyncHandler } from "../utils/asyncHandler";
import { parsePositiveIntId } from "../utils/validation";

export const eventsRouter = Router();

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

    const event = await getEventById(id);
    res.status(200).json({ event });
  })
);

eventsRouter.post(
  "/",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const event = await createEventRecord(req.body ?? {});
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

    const event = await updateEventRecord(id, req.body ?? {});
    res.status(200).json({ event });
  })
);

eventsRouter.post(
  "/:id/add-seats",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid event id" });
      return;
    }

    const event = await addEventSeats(id, Number(req.body?.seats));
    res.status(200).json({ event });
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
    const booking = await bookEventSeats(req.user!.id, eventId, tickets, {
      intentToken: req.body?.intentToken,
      card: req.body?.card,
      upiId: req.body?.upiId,
    });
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

    await deleteEventRecord(id);
    res.status(204).send();
  })
);

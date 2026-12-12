import { Router, Response } from "express";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth";
import { authenticateUser, registerUser } from "../services/authService";
import { asyncHandler } from "../utils/asyncHandler";

export const authRouter = Router();

authRouter.post(
  "/register",
  asyncHandler(async (req, res: Response) => {
    const result = await registerUser(req.body ?? {});
    res.status(201).json(result);
  })
);

authRouter.post(
  "/login",
  asyncHandler(async (req, res: Response) => {
    const result = await authenticateUser(req.body ?? {});
    res.status(200).json(result);
  })
);

authRouter.get(
  "/me",
  requireAuth,
  (req: AuthenticatedRequest, res: Response) => {
    res.status(200).json({ user: req.user });
  }
);

import { NextFunction, Request, Response } from "express";
import { sessionsRepo, UserRow, usersRepo } from "../repository.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: UserRow;
    }
  }
}

export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const token = req.cookies?.session as string | undefined;
  if (token) {
    const user = sessionsRepo.findUser(token);
    if (user) req.user = user;
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ ok: false, error: "Non connecté." });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user || usersRepo.effectiveRole(req.user) !== "admin") {
    res.status(403).json({ ok: false, error: "Réservé aux administrateurs." });
    return;
  }
  next();
}

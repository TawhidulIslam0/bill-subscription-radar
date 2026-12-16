import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { prisma } from "../db.js";

declare global {
  namespace Express {
    interface Request { userId?: string; timeZone?: string; }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.radar_session;
  if (!token) return res.status(401).json({ error: "Please sign in." });
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    res.clearCookie("radar_session", { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, path: "/" });
    return res.status(401).json({ error: "Session expired. Please sign in again." });
  }
  if (typeof payload === "string" || !payload.sub || typeof payload.version !== "number") {
    res.clearCookie("radar_session", { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, path: "/" });
    return res.status(401).json({ error: "Session is invalid. Please sign in again." });
  }
  const origin = req.get("origin");
  if (origin && origin !== config.clientOrigin) {
    return res.status(403).json({ error: "Request origin is not allowed." });
  }
  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { sessionVersion: true, timeZone: true }
    });
    if (!user || user.sessionVersion !== payload.version) {
      res.clearCookie("radar_session", { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, path: "/" });
      return res.status(401).json({ error: "Session has been revoked. Please sign in again." });
    }
    req.userId = payload.sub;
    req.timeZone = user.timeZone;
    next();
  } catch (error) {
    next(error);
  }
}

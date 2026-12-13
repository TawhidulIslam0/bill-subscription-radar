import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../db.js";
import { config } from "../config.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
const credentials = z.object({
  email: z.string().email().max(254).transform(v => v.toLowerCase().trim()),
  password: z.string().min(8).max(128)
});
const cookieOptions = {
  httpOnly: true, sameSite: "lax" as const, secure: config.cookieSecure,
  path: "/", maxAge: 7 * 24 * 60 * 60 * 1000
};
function issue(res: any, userId: string) {
  const token = jwt.sign({}, config.jwtSecret, { subject: userId, expiresIn: "7d" });
  res.cookie("radar_session", token, cookieOptions);
}

router.post("/register", async (req, res, next) => {
  try {
    const parsed = credentials.extend({
      defaultCurrency: z.string().length(3).default("USD"),
      leadDaysDefault: z.number().int().min(0).max(30).default(3)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const exists = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (exists) return res.status(409).json({ error: "An account with this email already exists." });
    const user = await prisma.user.create({
      data: {
        email: parsed.data.email,
        passwordHash: await bcrypt.hash(parsed.data.password, 12),
        defaultCurrency: parsed.data.defaultCurrency.toUpperCase(),
        leadDaysDefault: parsed.data.leadDaysDefault
      },
      select: { id: true, email: true, defaultCurrency: true, leadDaysDefault: true }
    });
    issue(res, user.id);
    res.status(201).json({ user });
  } catch (e) { next(e); }
});

router.post("/login", async (req, res, next) => {
  try {
    const parsed = credentials.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid email and password." });
    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    issue(res, user.id);
    res.json({ user: { id: user.id, email: user.email, defaultCurrency: user.defaultCurrency, leadDaysDefault: user.leadDaysDefault } });
  } catch (e) { next(e); }
});

router.post("/logout", (_req, res) => {
  res.clearCookie("radar_session", { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, path: "/" });
  res.json({ ok: true });
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { id: true, email: true, defaultCurrency: true, leadDaysDefault: true, createdAt: true }
    });
    if (!user) return res.status(401).json({ error: "Account not found." });
    res.json({ user });
  } catch (e) { next(e); }
});

export default router;

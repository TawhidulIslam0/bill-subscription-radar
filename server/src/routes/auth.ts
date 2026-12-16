import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import type { Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../db.js";
import { config } from "../config.js";
import { requireAuth } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rate-limit.js";
import { queueEmail } from "../services/email-outbox.js";

const router = Router();
const loginLimiter = rateLimit(10, 15 * 60_000);
const recoveryLimiter = rateLimit(5, 15 * 60_000);
const credentials = z.object({
  email: z.string().email().max(254).transform(v => v.toLowerCase().trim()),
  password: z.string().min(8).max(128)
});
const profileChanges = z.object({
  email: z.string().email().max(254).transform(v => v.toLowerCase().trim()).optional(),
  password: z.string().min(8).max(128).optional(),
  currentPassword: z.string().min(1).optional(),
  defaultCurrency: z.string().regex(/^[a-zA-Z]{3}$/).transform(v => v.toUpperCase()).optional(),
  leadDaysDefault: z.number().int().min(0).max(30).optional(),
  timeZone: z.string().min(1).max(100).optional(),
  theme: z.enum(["light", "dark"]).optional(),
  emailNotifications: z.boolean().optional(),
  renewalNotifications: z.boolean().optional(),
  trialNotifications: z.boolean().optional(),
  overdueNotifications: z.boolean().optional(),
  inAppNotifications: z.boolean().optional()
}).refine(data => data.email !== undefined || data.password !== undefined ||
  data.defaultCurrency !== undefined || data.leadDaysDefault !== undefined || data.timeZone !== undefined ||
  data.theme !== undefined || data.emailNotifications !== undefined || data.renewalNotifications !== undefined ||
  data.trialNotifications !== undefined || data.overdueNotifications !== undefined || data.inAppNotifications !== undefined);
const cookieOptions = {
  httpOnly: true, sameSite: "lax" as const, secure: config.cookieSecure,
  path: "/", maxAge: 7 * 24 * 60 * 60 * 1000
};
function issue(res: Response, userId: string, sessionVersion: number) {
  const token = jwt.sign({ version: sessionVersion }, config.jwtSecret, { subject: userId, expiresIn: "7d" });
  res.cookie("radar_session", token, cookieOptions);
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function createEmailToken(user: { id: string; email: string }, type: "password_reset" | "email_verification") {
  const token = randomBytes(32).toString("hex");
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + (type === "password_reset" ? 60 : 24 * 60) * 60_000);
  await prisma.authToken.updateMany({
    where: { userId: user.id, type, consumedAt: null },
    data: { consumedAt: createdAt }
  });
  await prisma.authToken.create({
    data: { userId: user.id, tokenHash: hashToken(token), type, expiresAt }
  });
  const url = new URL("/", config.clientOrigin);
  url.searchParams.set(type === "password_reset" ? "reset" : "verify", token);
  await queueEmail({
    userId: user.id,
    recipient: user.email,
    subject: type === "password_reset" ? "Reset your Radar password" : "Verify your Radar email",
    text: type === "password_reset"
      ? `Use this link within one hour to reset your password: ${url.toString()}`
      : `Use this link within 24 hours to verify your email address: ${url.toString()}`
  });
}

router.post("/register", loginLimiter, async (req, res, next) => {
  try {
    const parsed = credentials.extend({
      defaultCurrency: z.string().regex(/^[a-zA-Z]{3}$/).transform(value => value.toUpperCase()).default("USD"),
      leadDaysDefault: z.number().int().min(0).max(30).default(3)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const exists = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (exists) return res.status(409).json({ error: "An account with this email already exists." });
    const user = await prisma.user.create({
      data: {
        email: parsed.data.email,
        passwordHash: await bcrypt.hash(parsed.data.password, 12),
        defaultCurrency: parsed.data.defaultCurrency,
        leadDaysDefault: parsed.data.leadDaysDefault
      },
      select: { id: true, email: true, defaultCurrency: true, leadDaysDefault: true, sessionVersion: true }
    });
    await createEmailToken(user, "email_verification");
    issue(res, user.id, user.sessionVersion);
    res.status(201).json({ user: { id: user.id, email: user.email, defaultCurrency: user.defaultCurrency, leadDaysDefault: user.leadDaysDefault } });
  } catch (e) { next(e); }
});

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const parsed = credentials.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid email and password." });
    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    issue(res, user.id, user.sessionVersion);
    res.json({ user: { id: user.id, email: user.email, defaultCurrency: user.defaultCurrency, leadDaysDefault: user.leadDaysDefault } });
  } catch (e) { next(e); }
});

router.post("/forgot-password", recoveryLimiter, async (req, res, next) => {
  try {
    const parsed = z.object({ email: z.string().email().max(254).transform(value => value.toLowerCase().trim()) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid email address." });
    const user = await prisma.user.findUnique({ where: { email: parsed.data.email }, select: { id: true, email: true } });
    if (user) await createEmailToken(user, "password_reset");
    res.json({ ok: true, message: "If an account exists for that email, a reset link will be sent." });
  } catch (e) { next(e); }
});

router.post("/reset-password", recoveryLimiter, async (req, res, next) => {
  try {
    const parsed = z.object({ token: z.string().length(64), password: z.string().min(8).max(128) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide a valid reset token and a password of at least 8 characters." });
    const now = new Date();
    const result = await prisma.$transaction(async tx => {
      const token = await tx.authToken.findFirst({
        where: { tokenHash: hashToken(parsed.data.token), type: "password_reset", consumedAt: null, expiresAt: { gt: now } }
      });
      if (!token) return false;
      const consumed = await tx.authToken.updateMany({
        where: { id: token.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now }
      });
      if (!consumed.count) return false;
      await tx.user.update({
        where: { id: token.userId },
        data: { passwordHash: await bcrypt.hash(parsed.data.password, 12), sessionVersion: { increment: 1 } }
      });
      return true;
    });
    if (!result) return res.status(400).json({ error: "This password reset link is invalid or expired." });
    res.json({ ok: true, message: "Password has been reset. Sign in with your new password." });
  } catch (e) { next(e); }
});

router.post("/verify-email", recoveryLimiter, async (req, res, next) => {
  try {
    const parsed = z.object({ token: z.string().length(64) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide a valid verification token." });
    const now = new Date();
    const verified = await prisma.$transaction(async tx => {
      const token = await tx.authToken.findFirst({
        where: { tokenHash: hashToken(parsed.data.token), type: "email_verification", consumedAt: null, expiresAt: { gt: now } }
      });
      if (!token) return false;
      const consumed = await tx.authToken.updateMany({
        where: { id: token.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now }
      });
      if (!consumed.count) return false;
      await tx.user.update({ where: { id: token.userId }, data: { emailVerifiedAt: now } });
      return true;
    });
    if (!verified) return res.status(400).json({ error: "This verification link is invalid or expired." });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post("/verification/resend", recoveryLimiter, requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { id: true, email: true, emailVerifiedAt: true } });
    if (!user) return res.status(404).json({ error: "Account not found." });
    if (user.emailVerifiedAt) return res.json({ ok: true, message: "Email address is already verified." });
    await createEmailToken(user, "email_verification");
    res.json({ ok: true, message: "A verification email has been queued." });
  } catch (e) { next(e); }
});

router.post("/logout", async (req, res, next) => {
  try {
    const token = req.cookies?.radar_session;
    if (token) {
      try {
        const payload = jwt.verify(token, config.jwtSecret);
        if (typeof payload !== "string" && payload.sub) {
          await prisma.user.updateMany({ where: { id: payload.sub }, data: { sessionVersion: { increment: 1 } } });
        }
      } catch {
        // An expired or invalid cookie still needs to be cleared.
      }
    }
    res.clearCookie("radar_session", { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, path: "/" });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: {
        id: true, email: true, defaultCurrency: true, leadDaysDefault: true, createdAt: true,
        emailVerifiedAt: true, timeZone: true, theme: true, emailNotifications: true,
        renewalNotifications: true, trialNotifications: true, overdueNotifications: true, inAppNotifications: true
      }
    });
    if (!user) return res.status(401).json({ error: "Account not found." });
    res.json({ user });
  } catch (e) { next(e); }
});

router.patch("/me", requireAuth, async (req, res, next) => {
  try {
    const parsed = profileChanges.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid account settings." });

    const changes = parsed.data;
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) return res.status(404).json({ error: "Account not found." });

    const sensitiveChange = changes.password !== undefined || changes.email !== undefined && changes.email !== user.email;
    if (sensitiveChange) {
      if (!changes.currentPassword || !(await bcrypt.compare(changes.currentPassword, user.passwordHash))) {
        return res.status(401).json({ error: "Enter your current password to change your email or password." });
      }
    }

    if (changes.email && changes.email !== user.email) {
      const existing = await prisma.user.findUnique({ where: { email: changes.email } });
      if (existing) return res.status(409).json({ error: "An account with this email already exists." });
    }

    const timeZone = changes.timeZone;
    if (timeZone) {
      try { new Intl.DateTimeFormat("en-US", { timeZone }).format(); }
      catch { return res.status(400).json({ error: "Enter a valid IANA timezone." }); }
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(changes.email ? { email: changes.email } : {}),
        ...(changes.password ? { passwordHash: await bcrypt.hash(changes.password, 12) } : {}),
        ...(sensitiveChange ? { sessionVersion: { increment: 1 } } : {}),
        ...(changes.email && changes.email !== user.email ? { emailVerifiedAt: null } : {}),
        ...(changes.defaultCurrency ? { defaultCurrency: changes.defaultCurrency } : {}),
        ...(changes.leadDaysDefault !== undefined ? { leadDaysDefault: changes.leadDaysDefault } : {}),
        ...(changes.timeZone ? { timeZone: changes.timeZone } : {}),
        ...(changes.theme ? { theme: changes.theme } : {}),
        ...(changes.emailNotifications !== undefined ? { emailNotifications: changes.emailNotifications } : {}),
        ...(changes.renewalNotifications !== undefined ? { renewalNotifications: changes.renewalNotifications } : {}),
        ...(changes.trialNotifications !== undefined ? { trialNotifications: changes.trialNotifications } : {}),
        ...(changes.overdueNotifications !== undefined ? { overdueNotifications: changes.overdueNotifications } : {}),
        ...(changes.inAppNotifications !== undefined ? { inAppNotifications: changes.inAppNotifications } : {})
      },
      select: {
        id: true, email: true, defaultCurrency: true, leadDaysDefault: true, sessionVersion: true,
        emailVerifiedAt: true, timeZone: true, theme: true, emailNotifications: true,
        renewalNotifications: true, trialNotifications: true, overdueNotifications: true, inAppNotifications: true
      }
    });
    if (sensitiveChange) issue(res, updated.id, updated.sessionVersion);
    if (changes.email && changes.email !== user.email) await createEmailToken(updated, "email_verification");
    const { sessionVersion: _sessionVersion, ...safeUser } = updated;
    res.json({ user: safeUser });
  } catch (e) { next(e); }
});

router.delete("/me", requireAuth, async (req, res, next) => {
  try {
    const password = z.string().min(1).safeParse(req.body?.password);
    if (!password.success) return res.status(400).json({ error: "Enter your password to delete this account." });
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user || !(await bcrypt.compare(password.data, user.passwordHash))) {
      return res.status(401).json({ error: "Password is incorrect." });
    }
    await prisma.user.delete({ where: { id: user.id } });
    res.clearCookie("radar_session", { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, path: "/" });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;

import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { addCycle, dateOnly, todayUtc } from "../utils/dates.js";

const router = Router();
router.use(requireAuth);

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(40).default("other"),
  amountCents: z.number().int().min(0).max(100_000_000),
  currency: z.string().length(3).transform(v => v.toUpperCase()),
  billingCycle: z.enum(["weekly", "monthly", "quarterly", "annual"]),
  isTrial: z.boolean().default(false),
  trialEndsAt: z.string().optional().nullable(),
  nextRenewalDate: z.string(),
  remindDaysBefore: z.number().int().min(0).max(60),
  status: z.enum(["active", "paused", "canceled"]).default("active")
});

router.get("/", async (req, res, next) => {
  try {
    const status = req.query.status;
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const upcomingDays = Number(req.query.upcoming_days ?? 0);
    const where: any = { userId: req.userId };
    if (["active", "paused", "canceled"].includes(String(status))) where.status = status;
    if (category) where.category = category;
    if (upcomingDays > 0 && Number.isFinite(upcomingDays)) {
      const end = todayUtc(); end.setUTCDate(end.getUTCDate() + Math.min(upcomingDays, 365));
      where.nextRenewalDate = { gte: todayUtc(), lte: end };
    }
    const subscriptions = await prisma.subscription.findMany({
      where, orderBy: { nextRenewalDate: "asc" },
      include: { paymentLogs: { orderBy: { paidOn: "desc" }, take: 5 } }
    });
    res.json({ subscriptions });
  } catch (e) { next(e); }
});

router.post("/", async (req, res, next) => {
  try {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const d = parsed.data;
    const subscription = await prisma.subscription.create({
      data: {
        ...d,
        nextRenewalDate: dateOnly(d.nextRenewalDate),
        trialEndsAt: d.trialEndsAt ? dateOnly(d.trialEndsAt) : null,
        userId: req.userId!
      }
    });
    res.status(201).json({ subscription });
  } catch (e) { next(e); }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const parsed = schema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const existing = await prisma.subscription.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!existing) return res.status(404).json({ error: "Subscription not found." });
    const d: any = { ...parsed.data };
    if (d.nextRenewalDate) d.nextRenewalDate = dateOnly(d.nextRenewalDate);
    if (d.trialEndsAt !== undefined) d.trialEndsAt = d.trialEndsAt ? dateOnly(d.trialEndsAt) : null;
    const subscription = await prisma.subscription.update({ where: { id: existing.id }, data: d });
    res.json({ subscription });
  } catch (e) { next(e); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const result = await prisma.subscription.deleteMany({ where: { id: req.params.id, userId: req.userId } });
    if (!result.count) return res.status(404).json({ error: "Subscription not found." });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post("/:id/renew", async (req, res, next) => {
  try {
    const subscription = await prisma.subscription.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!subscription) return res.status(404).json({ error: "Subscription not found." });
    if (subscription.status !== "active") return res.status(400).json({ error: "Only active subscriptions can be marked paid." });
    const paidOn = req.body.paidOn ? dateOnly(req.body.paidOn) : todayUtc();
    const paidAmountCents = req.body.paidAmountCents ?? subscription.amountCents;
    if (!Number.isInteger(paidAmountCents) || paidAmountCents < 0) return res.status(400).json({ error: "Invalid payment amount." });
    const nextDate = addCycle(subscription.nextRenewalDate, subscription.billingCycle);
    const result = await prisma.$transaction(async tx => {
      const payment = await tx.paymentLog.create({
        data: { subscriptionId: subscription.id, paidAmountCents, paidOn, note: typeof req.body.note === "string" ? req.body.note.slice(0, 500) : null }
      });
      const updated = await tx.subscription.update({
        where: { id: subscription.id },
        data: { nextRenewalDate: nextDate, isTrial: false, trialEndsAt: null }
      });
      return { payment, subscription: updated };
    });
    res.json(result);
  } catch (e) { next(e); }
});

export default router;

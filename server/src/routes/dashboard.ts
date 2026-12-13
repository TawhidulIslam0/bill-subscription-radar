import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { todayUtc, daysBetween } from "../utils/dates.js";

const router = Router();
router.use(requireAuth);

router.get("/summary", async (req, res, next) => {
  try {
    const subscriptions = await prisma.subscription.findMany({
      where: { userId: req.userId, status: "active" },
      orderBy: { nextRenewalDate: "asc" }
    });
    const byCurrency: Record<string, { monthlyCents: number; annualCents: number; categories: Record<string, number> }> = {};
    const today = todayUtc();
    const dueSoon = subscriptions.filter(s => {
      const d = daysBetween(today, s.nextRenewalDate);
      return d >= 0 && d <= 7;
    });
    for (const s of subscriptions) {
      const factor = s.billingCycle === "weekly" ? 52 / 12 :
        s.billingCycle === "monthly" ? 1 :
        s.billingCycle === "quarterly" ? 1 / 3 : 1 / 12;
      const monthly = Math.round(s.amountCents * factor);
      byCurrency[s.currency] ??= { monthlyCents: 0, annualCents: 0, categories: {} };
      byCurrency[s.currency].monthlyCents += monthly;
      byCurrency[s.currency].annualCents += monthly * 12;
      byCurrency[s.currency].categories[s.category] = (byCurrency[s.currency].categories[s.category] ?? 0) + monthly;
    }
    const paymentHistory = await prisma.paymentLog.findMany({
      where: { subscription: { userId: req.userId } },
      orderBy: { paidOn: "desc" }, take: 8,
      include: { subscription: { select: { name: true, currency: true } } }
    });
    res.json({ byCurrency, dueSoon, paymentHistory, activeCount: subscriptions.length });
  } catch (e) { next(e); }
});

export default router;

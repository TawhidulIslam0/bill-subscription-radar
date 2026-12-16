import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { dateInTimeZone, daysBetween } from "../utils/dates.js";

const router = Router();
router.use(requireAuth);

router.get("/summary", async (req, res, next) => {
  try {
    const allSubscriptions = await prisma.subscription.findMany({
      where: { userId: req.userId },
      orderBy: { nextRenewalDate: "asc" }
    });
    const subscriptions = allSubscriptions.filter(s => s.status === "active");
    const byCurrency: Record<string, { monthlyCents: number; annualCents: number; categories: Record<string, number> }> = {};
    const today = dateInTimeZone(new Date(), req.timeZone ?? "UTC");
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
    const statusCounts = {
      active: subscriptions.length,
      paused: allSubscriptions.filter(s => s.status === "paused").length,
      canceled: allSubscriptions.filter(s => s.status === "canceled").length,
      trials: subscriptions.filter(s => s.isTrial).length
    };
    const overdue = subscriptions.filter(s => daysBetween(today, s.nextRenewalDate) < 0);
    const upcoming = {
      sevenDays: subscriptions.filter(s => daysBetween(today, s.nextRenewalDate) >= 0 && daysBetween(today, s.nextRenewalDate) <= 7),
      fourteenDays: subscriptions.filter(s => daysBetween(today, s.nextRenewalDate) >= 0 && daysBetween(today, s.nextRenewalDate) <= 14),
      thirtyDays: subscriptions.filter(s => daysBetween(today, s.nextRenewalDate) >= 0 && daysBetween(today, s.nextRenewalDate) <= 30)
    };
    const paymentHistory = await prisma.paymentLog.findMany({
      where: { subscription: { userId: req.userId } },
      orderBy: { paidOn: "desc" }, take: 8,
      include: { subscription: { select: { name: true, currency: true } } }
    });
    const trendStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1));
    const paidInWindow = await prisma.paymentLog.findMany({
      where: {
        subscription: { userId: req.userId },
        status: "paid",
        paidOn: { gte: trendStart }
      },
      select: { paidAmountCents: true, paidOn: true, subscription: { select: { currency: true } } }
    });
    const months = Array.from({ length: 6 }, (_, index) => {
      const month = new Date(Date.UTC(trendStart.getUTCFullYear(), trendStart.getUTCMonth() + index, 1));
      return {
        month: `${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, "0")}`,
        label: month.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })
      };
    });
    const monthlySpendTrend: Record<string, Array<{ month: string; label: string; amountCents: number }>> = {};
    for (const payment of paidInWindow) {
      const key = `${payment.paidOn.getUTCFullYear()}-${String(payment.paidOn.getUTCMonth() + 1).padStart(2, "0")}`;
      const currency = payment.subscription.currency;
      monthlySpendTrend[currency] ??= months.map(month => ({ ...month, amountCents: 0 }));
      const month = monthlySpendTrend[currency].find(item => item.month === key);
      if (month) month.amountCents += payment.paidAmountCents;
    }
    res.json({ byCurrency, dueSoon, paymentHistory, statusCounts, overdue, upcoming, monthlySpendTrend });
  } catch (e) { next(e); }
});

export default router;

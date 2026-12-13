import { Router } from "express";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { sendRenewalEmail } from "../services/mailer.js";
import { todayUtc } from "../utils/dates.js";

const router = Router();

router.post("/run-reminders", async (req, res, next) => {
  try {
    if (!req.header("x-cron-secret") || req.header("x-cron-secret") !== config.cronSecret) {
      return res.status(401).json({ error: "Unauthorized." });
    }
    const today = todayUtc();
    const candidates = await prisma.subscription.findMany({
      where: { status: "active" },
      include: { user: { select: { email: true } } }
    });
    let sent = 0, skipped = 0, failed = 0;
    for (const item of candidates) {
      const reminderDate = new Date(item.nextRenewalDate);
      reminderDate.setUTCDate(reminderDate.getUTCDate() - item.remindDaysBefore);
      if (reminderDate.toISOString().slice(0, 10) !== today.toISOString().slice(0, 10)) continue;

      const already = await prisma.reminderLog.findFirst({
        where: { subscriptionId: item.id, targetRenewalDate: item.nextRenewalDate, channel: "in_app" }
      });
      if (already) { skipped++; continue; }

      try {
        const emailed = await sendRenewalEmail(item.user.email, item.name, item.nextRenewalDate, item.amountCents, item.currency);
        await prisma.reminderLog.create({
          data: {
            subscriptionId: item.id,
            targetRenewalDate: item.nextRenewalDate,
            channel: "in_app"
          }
        });
        if (emailed) {
          await prisma.reminderLog.create({
            data: {
              subscriptionId: item.id,
              targetRenewalDate: item.nextRenewalDate,
              channel: "email"
            }
          }).catch(() => undefined);
        }
        sent++;
      } catch (error) {
        failed++;
        console.error("Reminder delivery failed", item.id, error);
      }
    }
    res.json({ ok: true, sent, skipped, failed, checkedAt: new Date().toISOString() });
  } catch (e) { next(e); }
});

export default router;

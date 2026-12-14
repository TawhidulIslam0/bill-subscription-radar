import { Router } from "express";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { addCycle, dateInTimeZone, dateOnly, daysBetween } from "../utils/dates.js";
import { processEmailOutbox, queueEmail } from "../services/email-outbox.js";

const router = Router();

router.post("/run-reminders", async (req, res, next) => {
  try {
    if (!req.header("x-cron-secret") || req.header("x-cron-secret") !== config.cronSecret) {
      return res.status(401).json({ error: "Unauthorized." });
    }

    const now = new Date();
    const candidates = await prisma.subscription.findMany({
      where: { status: "active" },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            timeZone: true,
            emailNotifications: true,
            inAppNotifications: true,
            renewalNotifications: true,
            trialNotifications: true,
            overdueNotifications: true
          }
        }
      }
    });

    let notificationsCreated = 0;
    let emailsQueued = 0;
    let trialsConverted = 0;
    let failed = 0;

    for (const item of candidates) {
      try {
        const today = dateInTimeZone(now, item.user.timeZone);
        const trialEnd = item.trialEndsAt ? dateOnly(item.trialEndsAt) : null;

        if (item.isTrial && trialEnd && daysBetween(today, trialEnd) <= 0) {
          const nextRenewalDate = addCycle(trialEnd, item.billingCycle);
          const converted = await prisma.subscription.updateMany({
            where: {
              id: item.id,
              userId: item.userId,
              status: "active",
              isTrial: true,
              trialEndsAt: item.trialEndsAt
            },
            data: { isTrial: false, trialEndsAt: null, nextRenewalDate }
          });
          if (converted.count) {
            trialsConverted++;
            const eventKey = `trial-expired:${item.id}:${trialEnd.toISOString().slice(0, 10)}`;
            const text = `${item.name}'s free trial ended. Its next billing date is ${nextRenewalDate.toISOString().slice(0, 10)}.`;
            if (item.user.inAppNotifications && item.user.trialNotifications) {
              const inserted = await prisma.notification.createMany({
                data: [{
                  userId: item.userId,
                  subscriptionId: item.id,
                  type: "trial",
                  title: "Free trial ended",
                  message: text,
                  dedupeKey: eventKey
                }],
                skipDuplicates: true
              });
              notificationsCreated += inserted.count;
            }
            if (item.user.emailNotifications && item.user.trialNotifications) {
              if (await queueEmail({
                userId: item.userId,
                recipient: item.user.email,
                subject: `Free trial ended: ${item.name}`,
                text,
                dedupeKey: `email:${eventKey}`
              })) emailsQueued++;
            }
          }
          continue;
        }

        const targetDate = item.isTrial && trialEnd ? trialEnd : dateOnly(item.nextRenewalDate);
        const daysUntil = daysBetween(today, targetDate);
        const type = daysUntil < 0 ? "overdue" : item.isTrial ? "trial" : "renewal";
        const preferenceEnabled = type === "overdue"
          ? item.user.overdueNotifications
          : type === "trial" ? item.user.trialNotifications : item.user.renewalNotifications;
        if (!preferenceEnabled) continue;
        if (daysUntil >= 0 && daysUntil !== item.remindDaysBefore) continue;

        const eventKey = `${type}:${item.id}:${targetDate.toISOString().slice(0, 10)}`;
        const title = type === "overdue"
          ? "Renewal is overdue"
          : type === "trial" ? "Free trial reminder" : "Upcoming renewal";
        const body = type === "overdue"
          ? `${item.name} was scheduled to renew on ${targetDate.toISOString().slice(0, 10)}.`
          : `${item.name} is scheduled for ${targetDate.toISOString().slice(0, 10)} in ${daysUntil} day${daysUntil === 1 ? "" : "s"}.`;

        if (item.user.inAppNotifications) {
          const inserted = await prisma.notification.createMany({
            data: [{
              userId: item.userId,
              subscriptionId: item.id,
              type,
              title,
              message: body,
              dedupeKey: eventKey
            }],
            skipDuplicates: true
          });
          notificationsCreated += inserted.count;
        }
        if (item.user.emailNotifications) {
          const formattedAmount = new Intl.NumberFormat(undefined, { style: "currency", currency: item.currency }).format(item.amountCents / 100);
          if (await queueEmail({
            userId: item.userId,
            recipient: item.user.email,
            subject: `${title}: ${item.name}`,
            text: `${body} Expected amount: ${formattedAmount}.`,
            dedupeKey: `email:${eventKey}`
          })) emailsQueued++;
        }
      } catch (error) {
        failed++;
        console.error(JSON.stringify({
          event: "reminder_processing_failed",
          subscriptionId: item.id,
          error: error instanceof Error ? error.message : "Unknown reminder error."
        }));
      }
    }

    const delivery = await processEmailOutbox();
    res.json({
      ok: true,
      checked: candidates.length,
      notificationsCreated,
      emailsQueued,
      trialsConverted,
      emailDelivery: delivery,
      failed,
      checkedAt: now.toISOString()
    });
  } catch (error) { next(error); }
});

export default router;

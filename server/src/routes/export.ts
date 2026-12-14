import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: {
        id: true,
        email: true,
        defaultCurrency: true,
        leadDaysDefault: true,
        emailVerifiedAt: true,
        timeZone: true,
        theme: true,
        emailNotifications: true,
        renewalNotifications: true,
        trialNotifications: true,
        overdueNotifications: true,
        inAppNotifications: true,
        createdAt: true,
        subscriptions: {
          orderBy: { createdAt: "asc" },
          include: {
            paymentLogs: {
              orderBy: { paidOn: "asc" },
              include: { receipt: { select: { id: true, fileName: true, mimeType: true, uploadedAt: true, data: true } } }
            },
            priceHistory: { orderBy: { recordedAt: "asc" } }
          }
        },
        categories: { orderBy: { name: "asc" } },
        templates: { orderBy: { createdAt: "asc" } },
        notifications: { orderBy: { createdAt: "asc" } }
      }
    });
    if (!user) return res.status(404).json({ error: "Account not found." });
    const exportData = {
      ...user,
      subscriptions: user.subscriptions.map(subscription => ({
        ...subscription,
        paymentLogs: subscription.paymentLogs.map(payment => ({
          ...payment,
          receipt: payment.receipt ? {
            id: payment.receipt.id,
            fileName: payment.receipt.fileName,
            mimeType: payment.receipt.mimeType,
            uploadedAt: payment.receipt.uploadedAt,
            dataBase64: Buffer.from(payment.receipt.data).toString("base64")
          } : null
        }))
      }))
    };
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="radar-account-export.json"');
    res.json({ schemaVersion: 1, exportedAt: new Date().toISOString(), user: exportData });
  } catch (error) { next(error); }
});

export default router;

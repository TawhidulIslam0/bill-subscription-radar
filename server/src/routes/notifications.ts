import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.userId },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { subscription: { select: { id: true, name: true, currency: true } } }
      }),
      prisma.notification.count({ where: { userId: req.userId, readAt: null } })
    ]);
    res.json({ notifications, unreadCount });
  } catch (error) { next(error); }
});

router.patch("/read-all", async (req, res, next) => {
  try {
    const result = await prisma.notification.updateMany({
      where: { userId: req.userId, readAt: null },
      data: { readAt: new Date() }
    });
    res.json({ updatedCount: result.count });
  } catch (error) { next(error); }
});

router.patch("/:notificationId/read", async (req, res, next) => {
  try {
    const result = await prisma.notification.updateMany({
      where: { id: req.params.notificationId, userId: req.userId, readAt: null },
      data: { readAt: new Date() }
    });
    if (!result.count) {
      const exists = await prisma.notification.findFirst({
        where: { id: req.params.notificationId, userId: req.userId },
        select: { id: true }
      });
      if (!exists) return res.status(404).json({ error: "Notification not found." });
    }
    res.json({ ok: true });
  } catch (error) { next(error); }
});

export default router;

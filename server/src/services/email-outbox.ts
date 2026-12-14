import { EmailOutboxStatus } from "@prisma/client";
import { prisma } from "../db.js";
import { sendEmail } from "./mailer.js";

const maxAttempts = 5;
const leaseDurationMs = 5 * 60 * 1000;

export async function queueEmail(input: {
  userId: string;
  recipient: string;
  subject: string;
  text: string;
  dedupeKey?: string;
}) {
  const result = await prisma.emailOutbox.createMany({
    data: [{
      userId: input.userId,
      recipient: input.recipient,
      subject: input.subject,
      text: input.text,
      dedupeKey: input.dedupeKey
    }],
    skipDuplicates: true
  });
  return result.count > 0;
}

export async function processEmailOutbox(limit = 100) {
  const now = new Date();
  const eligible = await prisma.emailOutbox.findMany({
    where: {
      OR: [
        { status: EmailOutboxStatus.pending, nextAttemptAt: { lte: now } },
        { status: EmailOutboxStatus.processing, leaseExpiresAt: { lte: now } }
      ]
    },
    orderBy: [{ nextAttemptAt: "asc" }, { createdAt: "asc" }],
    take: limit
  });
  let sent = 0;
  let failed = 0;

  for (const message of eligible) {
    const claimed = await prisma.emailOutbox.updateMany({
      where: {
        id: message.id,
        OR: [
          { status: EmailOutboxStatus.pending, nextAttemptAt: { lte: now } },
          { status: EmailOutboxStatus.processing, leaseExpiresAt: { lte: now } }
        ]
      },
      data: {
        status: EmailOutboxStatus.processing,
        attempts: { increment: 1 },
        leaseExpiresAt: new Date(now.getTime() + leaseDurationMs)
      }
    });
    if (!claimed.count) continue;

    const attempt = message.attempts + 1;
    try {
      await sendEmail(message.recipient, message.subject, message.text);
      await prisma.emailOutbox.update({
        where: { id: message.id },
        data: { status: EmailOutboxStatus.sent, sentAt: new Date(), leaseExpiresAt: null, lastError: null }
      });
      sent++;
    } catch (error) {
      const exhausted = attempt >= maxAttempts;
      const retryDelayMinutes = Math.min(2 ** (attempt - 1), 24 * 60);
      const messageText = error instanceof Error ? error.message : "Email delivery failed.";
      await prisma.emailOutbox.update({
        where: { id: message.id },
        data: {
          status: exhausted ? EmailOutboxStatus.failed : EmailOutboxStatus.pending,
          nextAttemptAt: new Date(now.getTime() + retryDelayMinutes * 60_000),
          leaseExpiresAt: null,
          lastError: messageText.slice(0, 1000)
        }
      });
      console.error(JSON.stringify({
        event: "email_delivery_failed",
        outboxId: message.id,
        attempt,
        willRetry: !exhausted,
        error: messageText
      }));
      failed++;
    }
  }
  return { sent, failed, checked: eligible.length };
}

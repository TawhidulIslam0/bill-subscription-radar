import { Router } from "express";
import { z } from "zod";
import { basename } from "node:path";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { addCycle, dateInTimeZone, dateOnly, daysBetween } from "../utils/dates.js";
import { parseCsv, stringifyCsv } from "../utils/csv.js";
import { extractReceiptText } from "../services/receipt-ocr.js";

const router = Router();
router.use(requireAuth);

const importFields = ["name", "amount", "currency", "billingCycle", "nextRenewalDate", "category", "remindDaysBefore", "isTrial", "trialEndsAt", "status", "notes", "cancellationUrl"] as const;
const importRowSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(40).default("other"),
  amountCents: z.number().int().min(0).max(100_000_000),
  currency: z.string().regex(/^[a-zA-Z]{3}$/).transform(v => v.toUpperCase()),
  billingCycle: z.enum(["weekly", "monthly", "quarterly", "annual"]),
  isTrial: z.boolean().default(false),
  trialEndsAt: z.string().nullable().optional().refine(value => value == null || isDateOnly(value)),
  notes: z.string().max(5000).nullable().optional(),
  cancellationUrl: z.string().trim().url().max(2048).nullable().optional(),
  nextRenewalDate: z.string().refine(isDateOnly, "Use a valid YYYY-MM-DD date."),
  remindDaysBefore: z.number().int().min(0).max(60).default(3),
  status: z.enum(["active", "paused", "canceled"]).default("active")
}).refine(record => !record.isTrial || Boolean(record.trialEndsAt), {
  message: "Trial end date is required for trials.",
  path: ["trialEndsAt"]
}).refine(record => !record.isTrial || record.trialEndsAt === record.nextRenewalDate, {
  message: "Trial end date must match the next renewal date.",
  path: ["trialEndsAt"]
});

function isDateOnly(value: string): boolean {
  try { dateOnly(value); return true; } catch { return false; }
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function mapImportRow(headers: string[], cells: string[], columnMap?: Record<string, string>) {
  const normalizedHeaders = headers.map(normalizeHeader);
  const aliases: Record<string, string[]> = {
    name: ["name", "subscription", "service"],
    amount: ["amount", "price", "cost"],
    currency: ["currency"],
    billingCycle: ["billingcycle", "cycle", "billingperiod"],
    nextRenewalDate: ["nextrenewaldate", "renewaldate", "nextpayment", "nextpaymentdate"],
    category: ["category"],
    remindDaysBefore: ["reminddaysbefore", "reminderdays", "leaddays"],
    isTrial: ["istrial", "trial"],
    trialEndsAt: ["trialendsat", "trialend", "trialenddate"],
    status: ["status"],
    notes: ["notes", "description"],
    cancellationUrl: ["cancellationurl", "cancellink", "cancelurl"]
  };
  const mapped: Record<string, string> = {};
  for (const field of importFields) {
    const requestedHeader = columnMap?.[field];
    const headerIndex = requestedHeader
      ? headers.indexOf(requestedHeader)
      : normalizedHeaders.findIndex(header => aliases[field].includes(normalizeHeader(header)));
    if (headerIndex >= 0) mapped[field] = cells[headerIndex] ?? "";
  }
  return mapped;
}

function validColumnMap(value: unknown): value is Record<string, string> | undefined {
  if (value === undefined) return true;
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.entries(value).every(([field, header]) =>
      importFields.includes(field as typeof importFields[number]) && typeof header === "string");
}

function buildDuplicateKey(record: { name: string; amountCents: number; currency: string; billingCycle: string; nextRenewalDate: string }) {
  return [record.name.trim().toLowerCase(), record.amountCents, record.currency.toUpperCase(), record.billingCycle, record.nextRenewalDate].join("|");
}

async function previewImport(userId: string, csvText: string, columnMap?: Record<string, string>) {
  const rows = parseCsv(csvText);
  if (rows.length < 2) throw new Error("CSV must include a header and at least one data row.");
  const [headers, ...dataRows] = rows;
  const existing = await prisma.subscription.findMany({
    where: { userId },
    select: { name: true, amountCents: true, currency: true, billingCycle: true, nextRenewalDate: true }
  });
  const seen = new Set(existing.map(item => buildDuplicateKey({
    ...item, nextRenewalDate: item.nextRenewalDate.toISOString().slice(0, 10)
  })));
  const results = dataRows.map((cells, index) => {
    const raw = mapImportRow(headers, cells, columnMap);
    const amount = raw.amount?.trim() ? Number(raw.amount) : Number.NaN;
    const trialValue = raw.isTrial?.trim().toLowerCase();
    if (trialValue && !["true", "false", "1", "0", "yes", "no"].includes(trialValue)) {
      return { line: index + 2, valid: false, duplicate: false, errors: ["Trial must be true or false."] };
    }
    const remindDaysBefore = raw.remindDaysBefore === undefined || raw.remindDaysBefore === ""
      ? 3 : Number(raw.remindDaysBefore);
    const isTrial = trialValue === "true" || trialValue === "1" || trialValue === "yes";
    const parsed = importRowSchema.safeParse({
      ...raw,
      amountCents: Number.isFinite(amount) ? Math.round(amount * 100) : Number.NaN,
      remindDaysBefore,
      isTrial,
      trialEndsAt: raw.trialEndsAt || null,
      notes: raw.notes || null,
      cancellationUrl: raw.cancellationUrl || null,
      status: raw.status || "active"
    });
    if (!parsed.success) {
      return { line: index + 2, valid: false, duplicate: false, errors: parsed.error.issues.map(issue => issue.message) };
    }
    const duplicate = seen.has(buildDuplicateKey(parsed.data));
    if (!duplicate) seen.add(buildDuplicateKey(parsed.data));
    return { line: index + 2, valid: true, duplicate, errors: [], record: parsed.data };
  });
  return {
    headers,
    rows: results.map(({ record, ...row }) => ({ ...row, ...(record ? { record } : {}) })),
    validCount: results.filter(row => row.valid).length,
    invalidCount: results.filter(row => !row.valid).length,
    duplicateCount: results.filter(row => row.duplicate).length
  };
}

function escapeCsvDownload(res: import("express").Response, filename: string, rows: readonly (readonly unknown[])[]) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(`\uFEFF${stringifyCsv(rows)}`);
}

router.post("/import/preview", async (req, res, next) => {
  try {
    if (typeof req.body?.csvText !== "string" || req.body.csvText.length > 1_000_000) {
      return res.status(400).json({ error: "Provide CSV text no larger than 1 MB." });
    }
    if (!validColumnMap(req.body.columnMap)) {
      return res.status(400).json({ error: "Column mapping must be an object." });
    }
    res.json(await previewImport(req.userId!, req.body.csvText, req.body.columnMap));
  } catch (e) { next(e); }
});

router.post("/import", async (req, res, next) => {
  try {
    if (typeof req.body?.csvText !== "string" || req.body.csvText.length > 1_000_000) {
      return res.status(400).json({ error: "Provide CSV text no larger than 1 MB." });
    }
    if (!validColumnMap(req.body.columnMap)) {
      return res.status(400).json({ error: "Column mapping must be an object." });
    }
    const preview = await previewImport(req.userId!, req.body.csvText, req.body.columnMap);
    const records = preview.rows.filter(row => row.valid && !row.duplicate && row.record).map(row => row.record!);
    const subscriptions = await prisma.$transaction(async tx => {
      const imported = [];
      for (const record of records) {
        const subscription = await tx.subscription.create({
          data: {
            ...record,
            nextRenewalDate: dateOnly(record.nextRenewalDate),
            trialEndsAt: record.trialEndsAt ? dateOnly(record.trialEndsAt) : null,
            userId: req.userId!
          }
        });
        await tx.priceHistory.create({
          data: {
            subscriptionId: subscription.id,
            amountCents: subscription.amountCents,
            currency: subscription.currency,
            billingCycle: subscription.billingCycle,
            source: "import"
          }
        });
        imported.push(subscription);
      }
      return imported;
    });
    res.status(201).json({
      importedCount: subscriptions.length,
      skippedCount: preview.invalidCount + preview.duplicateCount,
      invalidCount: preview.invalidCount,
      duplicateCount: preview.duplicateCount
    });
  } catch (e) { next(e); }
});

router.get("/export.csv", async (req, res, next) => {
  try {
    const subscriptions = await prisma.subscription.findMany({
      where: { userId: req.userId },
      orderBy: { nextRenewalDate: "asc" }
    });
    escapeCsvDownload(res, "subscriptions.csv", [
      ["name", "amount", "currency", "billing_cycle", "next_renewal_date", "category", "remind_days_before", "is_trial", "trial_ends_at", "status", "notes", "cancellation_url"],
      ...subscriptions.map(item => [
        item.name, (item.amountCents / 100).toFixed(2), item.currency, item.billingCycle,
        item.nextRenewalDate.toISOString().slice(0, 10), item.category, item.remindDaysBefore,
        item.isTrial, item.trialEndsAt?.toISOString().slice(0, 10) ?? "", item.status,
        item.notes ?? "", item.cancellationUrl ?? ""
      ])
    ]);
  } catch (e) { next(e); }
});

router.get("/payments/export.csv", async (req, res, next) => {
  try {
    const payments = await prisma.paymentLog.findMany({
      where: { subscription: { userId: req.userId } },
      orderBy: { paidOn: "desc" },
      include: { subscription: { select: { name: true, currency: true } } }
    });
    escapeCsvDownload(res, "payments.csv", [
      ["subscription", "amount", "currency", "paid_on", "renewal_date", "status", "note"],
      ...payments.map(payment => [
        payment.subscription.name, (payment.paidAmountCents / 100).toFixed(2),
        payment.subscription.currency, payment.paidOn.toISOString().slice(0, 10),
        payment.renewalDate?.toISOString().slice(0, 10) ?? "", payment.status, payment.note ?? ""
      ])
    ]);
  } catch (e) { next(e); }
});

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(40).default("other"),
  amountCents: z.number().int().min(0).max(100_000_000),
  currency: z.string().regex(/^[a-zA-Z]{3}$/).transform(v => v.toUpperCase()),
  billingCycle: z.enum(["weekly", "monthly", "quarterly", "annual"]),
  isTrial: z.boolean().default(false),
  trialEndsAt: z.string().nullable().optional().refine(value => value == null || isDateOnly(value)),
  notes: z.string().max(5000).nullable().optional(),
  cancellationUrl: z.string().trim().url().max(2048).nullable().optional(),
  nextRenewalDate: z.string().refine(isDateOnly, "Use a valid YYYY-MM-DD date."),
  remindDaysBefore: z.number().int().min(0).max(60),
  status: z.enum(["active", "paused", "canceled"]).default("active")
});
const createSchema = schema.refine(record => !record.isTrial || Boolean(record.trialEndsAt), {
  message: "Trial end date is required for trials.",
  path: ["trialEndsAt"]
}).refine(record => !record.isTrial || record.trialEndsAt === record.nextRenewalDate, {
  message: "Trial end date must match the next renewal date.",
  path: ["trialEndsAt"]
});

router.post("/bulk", async (req, res, next) => {
  try {
    const parsed = z.object({
      ids: z.array(z.string().uuid()).min(1).max(100),
      action: z.enum(["pause", "resume", "cancel", "delete"])
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid bulk operation." });
    if (new Set(parsed.data.ids).size !== parsed.data.ids.length) {
      return res.status(400).json({ error: "Subscription IDs must be unique." });
    }

    const result = parsed.data.action === "delete"
      ? await prisma.subscription.deleteMany({ where: { userId: req.userId, id: { in: parsed.data.ids } } })
      : await prisma.subscription.updateMany({
        where: { userId: req.userId, id: { in: parsed.data.ids } },
        data: { status: parsed.data.action === "pause" ? "paused" : parsed.data.action === "resume" ? "active" : "canceled" }
      });
    res.json({ updatedCount: result.count });
  } catch (error) { next(error); }
});

router.get("/payments", async (req, res, next) => {
  try {
    const payments = await prisma.paymentLog.findMany({
      where: { subscription: { userId: req.userId } },
      orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }],
      include: {
        subscription: { select: { id: true, name: true, currency: true } },
        receipt: { select: { id: true, fileName: true, mimeType: true, uploadedAt: true, extractedJson: true, extractedAt: true } }
      }
    });
    res.json({ payments });
  } catch (e) { next(e); }
});

const maxReceiptSize = 2 * 1024 * 1024;
const receiptTypes = ["application/pdf", "image/png", "image/jpeg"] as const;

router.post("/payments/:paymentId/receipt", async (req, res, next) => {
  try {
    const parsed = z.object({
      fileName: z.string().trim().min(1).max(200),
      mimeType: z.enum(receiptTypes),
      dataBase64: z.string().min(1).max(Math.ceil(maxReceiptSize * 4 / 3) + 4)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid receipt." });
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(parsed.data.dataBase64)) {
      return res.status(400).json({ error: "Receipt data must be valid base64." });
    }
    const bytes = Buffer.from(parsed.data.dataBase64, "base64");
    if (!bytes.length || bytes.length > maxReceiptSize) return res.status(413).json({ error: "Receipt must be smaller than 2 MB." });
    const signatureMatches =
      parsed.data.mimeType === "application/pdf" ? bytes.subarray(0, 5).toString("ascii") === "%PDF-" :
      parsed.data.mimeType === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) :
      bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!signatureMatches) return res.status(400).json({ error: "File content does not match the selected receipt type." });

    const payment = await prisma.paymentLog.findFirst({
      where: { id: req.params.paymentId, subscription: { userId: req.userId } },
      select: { id: true }
    });
    if (!payment) return res.status(404).json({ error: "Payment not found." });
    const fileName = basename(parsed.data.fileName).replace(/[\u0000-\u001f\u007f"]/g, "_").slice(0, 120) || "receipt";
    const extraction = await extractReceiptText(parsed.data.mimeType, bytes);
    const receipt = await prisma.receipt.upsert({
      where: { paymentLogId: payment.id },
      create: {
        paymentLogId: payment.id, fileName, mimeType: parsed.data.mimeType, data: bytes,
        extractedText: extraction.text || null,
        extractedJson: {
          merchant: extraction.merchant,
          amountCents: extraction.amountCents,
          currency: extraction.currency,
          paidOn: extraction.paidOn,
          confidence: extraction.confidence
        },
        extractedAt: new Date()
      },
      update: {
        fileName, mimeType: parsed.data.mimeType, data: bytes, uploadedAt: new Date(),
        extractedText: extraction.text || null,
        extractedJson: {
          merchant: extraction.merchant,
          amountCents: extraction.amountCents,
          currency: extraction.currency,
          paidOn: extraction.paidOn,
          confidence: extraction.confidence
        },
        extractedAt: new Date()
      },
      select: { id: true, fileName: true, mimeType: true, uploadedAt: true, extractedJson: true, extractedAt: true }
    });
    res.status(201).json({ receipt });
  } catch (error) { next(error); }
});

router.get("/payments/:paymentId/receipt", async (req, res, next) => {
  try {
    const receipt = await prisma.receipt.findFirst({
      where: { paymentLogId: req.params.paymentId, payment: { subscription: { userId: req.userId } } }
    });
    if (!receipt) return res.status(404).json({ error: "Receipt not found." });
    const safeName = basename(receipt.fileName).replace(/["\r\n]/g, "_");
    res.setHeader("Content-Type", receipt.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    res.send(Buffer.from(receipt.data));
  } catch (error) { next(error); }
});

router.delete("/payments/:paymentId/receipt", async (req, res, next) => {
  try {
    const receipt = await prisma.receipt.findFirst({
      where: { paymentLogId: req.params.paymentId, payment: { subscription: { userId: req.userId } } },
      select: { id: true }
    });
    if (!receipt) return res.status(404).json({ error: "Receipt not found." });
    await prisma.receipt.delete({ where: { id: receipt.id } });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

router.patch("/payments/:paymentId", async (req, res, next) => {
  try {
    const changes = z.object({
      paidAmountCents: z.number().int().min(0).max(100_000_000).optional(),
      paidOn: z.string().refine(isDateOnly, "Use a valid YYYY-MM-DD date.").optional(),
      note: z.string().max(500).nullable().optional(),
      status: z.enum(["paid", "failed"]).optional()
    }).refine(data => data.paidAmountCents !== undefined || data.paidOn !== undefined || data.note !== undefined || data.status !== undefined).safeParse(req.body);
    if (!changes.success) return res.status(400).json({ error: changes.error.issues[0]?.message ?? "Invalid payment details." });
    const payment = await prisma.paymentLog.findFirst({
      where: { id: req.params.paymentId, subscription: { userId: req.userId } },
      include: { subscription: { select: { userId: true, status: true, nextRenewalDate: true, billingCycle: true } } }
    });
    if (!payment) return res.status(404).json({ error: "Payment not found." });
    const updated = await prisma.$transaction(async tx => {
      const result = await tx.paymentLog.update({
        where: { id: payment.id },
        data: {
          ...changes.data,
          ...(changes.data.paidOn ? { paidOn: dateOnly(changes.data.paidOn) } : {})
        }
      });
      if (changes.data.status && payment.renewalDate && payment.subscription.status === "active") {
        const renewalDate = dateOnly(payment.renewalDate);
        const nextAfterRenewal = addCycle(renewalDate, payment.subscription.billingCycle);
        if (payment.status === "paid" && changes.data.status === "failed" &&
          dateOnly(payment.subscription.nextRenewalDate).getTime() === nextAfterRenewal.getTime()) {
          await tx.subscription.updateMany({
            where: { id: payment.subscriptionId, userId: req.userId, status: "active", nextRenewalDate: nextAfterRenewal },
            data: { nextRenewalDate: renewalDate }
          });
        } else if (payment.status === "failed" && changes.data.status === "paid" &&
          dateOnly(payment.subscription.nextRenewalDate).getTime() === renewalDate.getTime()) {
          await tx.subscription.updateMany({
            where: { id: payment.subscriptionId, userId: req.userId, status: "active", nextRenewalDate: renewalDate },
            data: { nextRenewalDate: nextAfterRenewal, isTrial: false, trialEndsAt: null }
          });
        }
      }
      return result;
    });
    res.json({ payment: updated });
  } catch (e) { next(e); }
});

router.delete("/payments/:paymentId", async (req, res, next) => {
  try {
    const payment = await prisma.paymentLog.findFirst({
      where: { id: req.params.paymentId, subscription: { userId: req.userId } }
    });
    if (!payment) return res.status(404).json({ error: "Payment not found." });
    await prisma.paymentLog.delete({ where: { id: payment.id } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.get("/", async (req, res, next) => {
  try {
    const status = req.query.status;
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const upcomingDays = Number(req.query.upcoming_days ?? 0);
    const today = dateInTimeZone(new Date(), req.timeZone ?? "UTC");
    const where: any = { userId: req.userId };
    if (["active", "paused", "canceled"].includes(String(status))) where.status = status;
    if (category) where.category = category;
    if (upcomingDays > 0 && Number.isFinite(upcomingDays)) {
      const end = new Date(today);
      end.setUTCDate(end.getUTCDate() + Math.min(upcomingDays, 365));
      where.nextRenewalDate = { gte: today, lte: end };
    }
    const subscriptions = await prisma.subscription.findMany({
      where, orderBy: { nextRenewalDate: "asc" },
      include: {
        paymentLogs: { orderBy: { paidOn: "desc" }, take: 5 },
        priceHistory: { orderBy: { recordedAt: "desc" }, take: 10 }
      }
    });
    res.json({ subscriptions: subscriptions.map(subscription => {
      const currentRenewal = dateOnly(subscription.nextRenewalDate).getTime();
      const currentPayment = subscription.paymentLogs.find(payment =>
        payment.renewalDate && dateOnly(payment.renewalDate).getTime() === currentRenewal);
      const paymentStatus = subscription.status !== "active"
        ? null
        : currentPayment?.status ?? (daysBetween(today, subscription.nextRenewalDate) < 0 ? "overdue" : "projected");
      const latestPrice = subscription.priceHistory[0];
      const previousPrice = subscription.priceHistory[1];
      const monthlyCost = (amountCents: number, cycle: string) => Math.round(amountCents * (
        cycle === "weekly" ? 52 / 12 : cycle === "quarterly" ? 1 / 3 : cycle === "annual" ? 1 / 12 : 1
      ));
      const previousMonthlyCents = previousPrice ? monthlyCost(previousPrice.amountCents, previousPrice.billingCycle) : null;
      const currentMonthlyCents = latestPrice ? monthlyCost(latestPrice.amountCents, latestPrice.billingCycle) : null;
      const priceIncrease = latestPrice && previousPrice &&
        latestPrice.currency === previousPrice.currency &&
        previousMonthlyCents !== null &&
        currentMonthlyCents !== null &&
        currentMonthlyCents > previousMonthlyCents
        ? {
          previousMonthlyCents,
          currentMonthlyCents,
          increasePercent: Math.round((currentMonthlyCents - previousMonthlyCents) / Math.max(1, previousMonthlyCents) * 1000) / 10,
          currency: latestPrice.currency
        }
        : null;
      return { ...subscription, paymentStatus, priceIncrease };
    }) });
  } catch (e) { next(e); }
});

router.post("/", async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const d = parsed.data;
    const subscription = await prisma.$transaction(async tx => {
      const created = await tx.subscription.create({
        data: {
          ...d,
          nextRenewalDate: dateOnly(d.nextRenewalDate),
          trialEndsAt: d.trialEndsAt ? dateOnly(d.trialEndsAt) : null,
          userId: req.userId!
        }
      });
      await tx.priceHistory.create({
        data: {
          subscriptionId: created.id,
          amountCents: created.amountCents,
          currency: created.currency,
          billingCycle: created.billingCycle,
          source: "created"
        }
      });
      return created;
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
    const nextIsTrial = d.isTrial ?? existing.isTrial;
    const nextTrialEnd = d.trialEndsAt !== undefined ? d.trialEndsAt : existing.trialEndsAt;
    if (nextIsTrial && !nextTrialEnd) {
      return res.status(400).json({ error: "Trial end date is required for trials." });
    }
    const trialDatesChanged = d.isTrial !== undefined || d.trialEndsAt !== undefined || d.nextRenewalDate !== undefined;
    if (nextIsTrial && trialDatesChanged) {
      const trialEndDate = d.trialEndsAt !== undefined
        ? d.trialEndsAt
        : existing.trialEndsAt ? dateOnly(existing.trialEndsAt).toISOString().slice(0, 10) : null;
      const renewalDate = d.nextRenewalDate ?? dateOnly(existing.nextRenewalDate).toISOString().slice(0, 10);
      if (trialEndDate !== renewalDate) {
        return res.status(400).json({ error: "Trial end date must match the next renewal date." });
      }
    }
    if (d.nextRenewalDate) d.nextRenewalDate = dateOnly(d.nextRenewalDate);
    if (d.trialEndsAt !== undefined) d.trialEndsAt = d.trialEndsAt ? dateOnly(d.trialEndsAt) : null;
    const subscription = await prisma.$transaction(async tx => {
      const updated = await tx.subscription.update({ where: { id: existing.id }, data: d });
      if (existing.amountCents !== updated.amountCents ||
        existing.currency !== updated.currency ||
        existing.billingCycle !== updated.billingCycle) {
        await tx.priceHistory.create({
          data: {
            subscriptionId: updated.id,
            amountCents: updated.amountCents,
            currency: updated.currency,
            billingCycle: updated.billingCycle,
            source: "updated"
          }
        });
      }
      return updated;
    });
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

const renewalSchema = z.object({
  paidOn: z.string().refine(isDateOnly, "Use a valid YYYY-MM-DD date.").optional(),
  paidAmountCents: z.number().int().min(0).max(100_000_000).optional(),
  note: z.string().max(500).nullable().optional()
});

router.post("/:id/renew", async (req, res, next) => {
  try {
    const parsed = renewalSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid renewal details." });
    const subscription = await prisma.subscription.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!subscription) return res.status(404).json({ error: "Subscription not found." });
    if (subscription.status !== "active") return res.status(400).json({ error: "Only active subscriptions can be marked paid." });
    const paidOn = parsed.data.paidOn
      ? dateOnly(parsed.data.paidOn)
      : dateInTimeZone(new Date(), req.timeZone ?? "UTC");
    const paidAmountCents = parsed.data.paidAmountCents ?? subscription.amountCents;
    const nextDate = addCycle(subscription.nextRenewalDate, subscription.billingCycle);
    const result = await prisma.$transaction(async tx => {
      const advanced = await tx.subscription.updateMany({
        where: {
          id: subscription.id,
          userId: req.userId,
          status: "active",
          nextRenewalDate: subscription.nextRenewalDate
        },
        data: { nextRenewalDate: nextDate, isTrial: false, trialEndsAt: null }
      });
      if (advanced.count === 0) return null;
      const payment = await tx.paymentLog.create({
        data: {
          subscriptionId: subscription.id,
          renewalDate: subscription.nextRenewalDate,
          paidAmountCents,
          paidOn,
          status: "paid",
          note: parsed.data.note ?? null
        }
      });
      return { payment };
    });
    if (!result) return res.status(409).json({ error: "This renewal has already been recorded. Refresh and try again." });
    res.json(result);
  } catch (e) { next(e); }
});

export default router;

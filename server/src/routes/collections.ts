import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const categories = Router();
categories.use(requireAuth);
const categorySchema = z.object({
  name: z.string().trim().min(1).max(40).transform(value => value.toLowerCase())
});

categories.get("/", async (req, res, next) => {
  try {
    const result = await prisma.category.findMany({ where: { userId: req.userId }, orderBy: { name: "asc" } });
    res.json({ categories: result });
  } catch (error) { next(error); }
});

categories.post("/", async (req, res, next) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const existing = await prisma.category.findFirst({ where: { userId: req.userId, name: parsed.data.name } });
    if (existing) return res.status(409).json({ error: "That category already exists." });
    const category = await prisma.category.create({ data: { userId: req.userId!, name: parsed.data.name } });
    res.status(201).json({ category });
  } catch (error) { next(error); }
});

categories.patch("/:categoryId", async (req, res, next) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const current = await prisma.category.findFirst({ where: { id: req.params.categoryId, userId: req.userId } });
    if (!current) return res.status(404).json({ error: "Category not found." });
    const duplicate = await prisma.category.findFirst({
      where: { userId: req.userId, name: parsed.data.name, id: { not: current.id } }
    });
    if (duplicate) return res.status(409).json({ error: "That category already exists." });
    const category = await prisma.$transaction(async tx => {
      await tx.subscription.updateMany({
        where: { userId: req.userId, category: current.name },
        data: { category: parsed.data.name }
      });
      return tx.category.update({ where: { id: current.id }, data: { name: parsed.data.name } });
    });
    res.json({ category });
  } catch (error) { next(error); }
});

categories.delete("/:categoryId", async (req, res, next) => {
  try {
    const category = await prisma.category.findFirst({ where: { id: req.params.categoryId, userId: req.userId } });
    if (!category) return res.status(404).json({ error: "Category not found." });
    const inUse = await prisma.subscription.count({
      where: { userId: req.userId, category: category.name }
    });
    if (inUse) return res.status(409).json({ error: "Move subscriptions to another category before deleting this one." });
    await prisma.category.delete({ where: { id: category.id } });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

const templates = Router();
templates.use(requireAuth);
const templateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(40).default("other"),
  amountCents: z.number().int().min(0).max(100_000_000),
  currency: z.string().regex(/^[a-zA-Z]{3}$/).transform(value => value.toUpperCase()),
  billingCycle: z.enum(["weekly", "monthly", "quarterly", "annual"]),
  isTrial: z.boolean().default(false),
  remindDaysBefore: z.number().int().min(0).max(60).default(3)
});

templates.get("/", async (req, res, next) => {
  try {
    const result = await prisma.subscriptionTemplate.findMany({
      where: { userId: req.userId },
      orderBy: { name: "asc" }
    });
    res.json({ templates: result });
  } catch (error) { next(error); }
});

templates.post("/", async (req, res, next) => {
  try {
    const parsed = templateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const template = await prisma.subscriptionTemplate.create({
      data: { ...parsed.data, userId: req.userId! }
    });
    res.status(201).json({ template });
  } catch (error) { next(error); }
});

templates.patch("/:templateId", async (req, res, next) => {
  try {
    const parsed = templateSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    if (!Object.keys(parsed.data).length) return res.status(400).json({ error: "Provide at least one template field to update." });
    const current = await prisma.subscriptionTemplate.findFirst({
      where: { id: req.params.templateId, userId: req.userId }
    });
    if (!current) return res.status(404).json({ error: "Template not found." });
    const template = await prisma.subscriptionTemplate.update({
      where: { id: current.id },
      data: parsed.data
    });
    res.json({ template });
  } catch (error) { next(error); }
});

templates.delete("/:templateId", async (req, res, next) => {
  try {
    const deleted = await prisma.subscriptionTemplate.deleteMany({
      where: { id: req.params.templateId, userId: req.userId }
    });
    if (!deleted.count) return res.status(404).json({ error: "Template not found." });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

export { categories, templates };

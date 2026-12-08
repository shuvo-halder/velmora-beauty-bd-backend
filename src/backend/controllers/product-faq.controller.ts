import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/db";
import { AppError } from "../utils/AppError";

const listProductFaqs = async (productId: string) => {
  const links = await prisma.productFaq.findMany({
    where: { productId, faq: { deletedAt: null } },
    include: { faq: { include: { category: true } } },
    orderBy: { sortOrder: "asc" },
  });
  return links.map(({ faq, sortOrder }) => ({
    id: faq.id,
    question: faq.question,
    answer: faq.answer,
    category: faq.category ? { id: faq.category.id, name: faq.category.name } : null,
    sortOrder,
    isActive: faq.isActive,
  }));
};

export const getProductFaqs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ data: { productId: req.params.productId, faqs: await listProductFaqs(req.params.productId) } });
  } catch (error) { next(error); }
};

export const assignProductFaq = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { productId } = req.params;
    const { faqId, sortOrder = 0 } = req.body;
    const faq = await prisma.fAQ.findFirst({ where: { id: faqId, deletedAt: null } });
    if (!faq) throw new AppError("FAQ not found", 404, "FAQ_NOT_FOUND");
    await prisma.productFaq.upsert({
      where: { productId_faqId: { productId, faqId } },
      create: { productId, faqId, sortOrder },
      update: { sortOrder },
    });
    res.status(201).json({ data: { productId, faqs: await listProductFaqs(productId) } });
  } catch (error) { next(error); }
};

export const reorderProductFaqs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { productId } = req.params;
    const { faqIds } = req.body as { faqIds: string[] };
    const existing = await prisma.productFaq.findMany({ where: { productId }, select: { faqId: true } });
    const currentIds = new Set(existing.map(link => link.faqId));
    if (faqIds.length !== currentIds.size || new Set(faqIds).size !== faqIds.length || faqIds.some(id => !currentIds.has(id))) {
      throw new AppError("FAQ order must contain every assigned FAQ exactly once", 400, "INVALID_FAQ_ORDER");
    }
    await prisma.$transaction(faqIds.map((faqId, sortOrder) => prisma.productFaq.update({
      where: { productId_faqId: { productId, faqId } },
      data: { sortOrder },
    })));
    res.json({ data: { productId, faqs: await listProductFaqs(productId) } });
  } catch (error) { next(error); }
};

export const removeProductFaq = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { productId, faqId } = req.params;
    await prisma.productFaq.deleteMany({ where: { productId, faqId } });
    res.json({ data: { productId, faqs: await listProductFaqs(productId) } });
  } catch (error) { next(error); }
};

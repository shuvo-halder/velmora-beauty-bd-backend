import { Response, NextFunction } from "express";
import crypto from "crypto";
import { prisma } from "../config/db";
import { AuthRequest } from "../middlewares/auth";
import { AppError } from "../utils/AppError";
import { CustomerRewardService } from "../services/customer-reward.service";

export const getCustomerRewards = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await CustomerRewardService.listRewards({ page: Number(req.query.page) || 1, limit: Number(req.query.limit) || 20, search: String(req.query.search || "") });
    res.json({ status: "success", data });
  } catch (error) { next(error); }
};

export const assignCustomerReward = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { customerId } = req.params;
    const customer = await prisma.customer.findFirst({ where: { id: customerId, deletedAt: null } });
    if (!customer) return next(new AppError("Customer not found", 404, "NOT_FOUND"));
    const type = req.body.discountType === "free_shipping" ? "free_shipping" : req.body.discountType === "fixed" ? "fixed" : "percentage";
    const value = type === "free_shipping" ? 0 : Number(req.body.discountValue);
    if (!Number.isFinite(value) || value < 0 || (type === "percentage" && value > 100)) return next(new AppError("Invalid reward value", 400, "INVALID_REWARD"));
    const days = Math.min(365, Math.max(1, Number(req.body.validDays) || 30));
    const code = String(req.body.code || `MANUAL-${crypto.randomBytes(4).toString("hex").toUpperCase()}`).trim().toUpperCase();
    const existing = await prisma.coupon.findUnique({ where: { code } });
    if (existing) return next(new AppError("Coupon code already exists", 409, "DUPLICATE_CODE"));
    const coupon = await prisma.coupon.create({ data: { code, discountType: type, discountValue: value, validFrom: new Date(), validUntil: new Date(Date.now() + days * 86400000), isActive: true, usageLimit: 1, usagePerCustomer: 1, customerId, isReward: true, rewardSource: "MANUAL", rewardOrderCount: Number(req.body.rewardOrderCount) || null } });
    res.status(201).json({ status: "success", data: { reward: coupon } });
  } catch (error) { next(error); }
};

export const revokeCustomerReward = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const reward = await prisma.coupon.updateMany({ where: { id: req.params.id, isReward: true, deletedAt: null }, data: { isActive: false } });
    if (!reward.count) return next(new AppError("Reward not found", 404, "NOT_FOUND"));
    res.json({ status: "success", message: "Customer reward revoked" });
  } catch (error) { next(error); }
};

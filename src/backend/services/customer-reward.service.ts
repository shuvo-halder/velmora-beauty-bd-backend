import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { prisma } from "../config/db";

const QUALIFYING_STATUSES = ["Delivered", "DELIVERED", "Completed", "COMPLETED"];
const PURCHASE_THRESHOLD = 3;
const DEFAULT_DISCOUNT_PERCENT = 10;
const DEFAULT_VALID_DAYS = 30;

export class CustomerRewardService {
  static async countQualifyingOrders(customerId: string, db: PrismaClient | any = prisma) {
    return db.order.count({
      where: { customerId, deletedAt: null, status: { in: QUALIFYING_STATUSES } },
    });
  }

  static async assignAutomaticReward(customerId: string, db: PrismaClient | any = prisma) {
    const count = await this.countQualifyingOrders(customerId, db);
    if (count < PURCHASE_THRESHOLD) return null;

    const milestone = Math.floor(count / PURCHASE_THRESHOLD) * PURCHASE_THRESHOLD;
    const existing = await db.coupon.findFirst({
      where: { customerId, isReward: true, rewardOrderCount: milestone, deletedAt: null },
    });
    if (existing) return existing;

    const customer = await db.customer.findUnique({ where: { id: customerId }, select: { phone: true } });
    const phoneSuffix = (customer?.phone || "CUSTOMER").replace(/\D/g, "").slice(-6);
    const code = `LOYALTY-${phoneSuffix}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const now = new Date();
    return db.coupon.create({
      data: {
        code,
        discountType: "percentage",
        discountValue: DEFAULT_DISCOUNT_PERCENT,
        validFrom: now,
        validUntil: new Date(now.getTime() + DEFAULT_VALID_DAYS * 24 * 60 * 60 * 1000),
        isActive: true,
        usageLimit: 1,
        usagePerCustomer: 1,
        customerId,
        isReward: true,
        rewardSource: "AUTOMATIC",
        rewardOrderCount: milestone,
      },
    });
  }

  static async listRewards(params: { page?: number; limit?: number; search?: string } = {}) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const search = params.search?.trim();
    const where: any = { isReward: true, deletedAt: null };
    if (search) {
      where.customer = { OR: [
        { firstName: { contains: search, mode: "insensitive" } },
        { lastName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ] };
    }
    const [total, rewards] = await Promise.all([
      prisma.coupon.count({ where }),
      prisma.coupon.findMany({ where, include: { customer: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
    ]);
    return { rewards, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 } };
  }
}

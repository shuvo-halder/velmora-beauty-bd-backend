import { Request, Response, NextFunction } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { prisma } from "../config/db";
import { AuthRequest } from "../middlewares/auth";
import { AppError } from "../utils/AppError";
import { AuditService } from "../services/audit.service";

export const getLowStock = asyncHandler(async (req: Request, res: Response) => {
  const lowStock = await prisma.inventory.findMany({
    where: {
      deletedAt: null,
      quantityAvailable: {
        lte: prisma.inventory.fields.lowStockThreshold
      },
      AND: [
        {
          quantityAvailable: {
            gt: 0
          }
        }
      ]
    },
    include: {
      product: true,
      variant: {
        include: {
          product: true
        }
      },
      warehouse: true
    }
  });

  res.status(200).json({ success: true, data: lowStock });
});

export const getOutOfStock = asyncHandler(async (req: Request, res: Response) => {
  const outOfStock = await prisma.inventory.findMany({
    where: {
      deletedAt: null,
      quantityAvailable: {
        lte: 0
      }
    },
    include: {
      product: true,
      variant: {
        include: {
          product: true
        }
      },
      warehouse: true
    }
  });

  res.status(200).json({ success: true, data: outOfStock });
});

export const getInventoryValue = asyncHandler(async (req: Request, res: Response) => {
  const inventories = await prisma.inventory.findMany({
    where: {
      deletedAt: null,
      quantityAvailable: {
        gt: 0
      }
    },
    include: {
      product: true,
      variant: true
    }
  });

  let totalValue = 0;
  for (const inv of inventories) {
    let price = 0;
    if (inv.variant && inv.variant.price) {
      price = Number(inv.variant.price);
    } else if (inv.product && inv.product.price) {
      price = Number(inv.product.price);
    }
    totalValue += (inv.quantityAvailable * price);
  }

  res.status(200).json({ success: true, data: { totalValue } });
});

export const getAllInventory = asyncHandler(async (req: Request, res: Response) => {
  const inventory = await prisma.inventory.findMany({
    where: {
      deletedAt: null
    },
    include: {
      product: true,
      variant: {
        include: {
          product: true
        }
      },
      warehouse: true
    }
  });

  res.status(200).json({ success: true, data: inventory });
});

export const adjustInventory = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const inventoryId = req.params.id;
    const quantity = Number(req.body.quantity);
    const reason = String(req.body.reason || "").trim();

    const updated = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM "Inventory" WHERE id = ${inventoryId} FOR UPDATE`;
      const current = await tx.inventory.findFirst({
        where: { id: inventoryId, deletedAt: null },
        include: { product: true, variant: { include: { product: true } }, warehouse: true },
      });
      if (!current) throw new AppError("Inventory record not found", 404, "NOT_FOUND");

      return tx.inventory.update({
        where: { id: inventoryId },
        data: { quantityAvailable: quantity, quantity },
        include: { product: true, variant: { include: { product: true } }, warehouse: true },
      });
    });

    await AuditService.logInventoryUpdated(req.user?.id || null, inventoryId, {
      source: "MANUAL_ADJUSTMENT",
      quantity: updated.quantityAvailable,
      reason,
      productId: updated.productId,
      variantId: updated.variantId,
      warehouseId: updated.warehouseId,
    }, req);

    res.status(200).json({ status: "success", message: "Inventory adjusted successfully", data: updated });
  } catch (error) {
    next(error);
  }
};

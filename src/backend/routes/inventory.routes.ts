import express from "express";
import {
  getLowStock,
  getOutOfStock,
  getInventoryValue,
  getAllInventory,
  adjustInventory,
} from "../controllers/inventory.controller";
import { requireAuth, requirePermission } from "../middlewares/auth";
import { validateBody, validateParamsUUID } from "../middlewares/validation";
import { adjustInventorySchema } from "../validators/inventory.validator";

const router = express.Router();

router.use(requireAuth);

router.get("/low-stock", requirePermission("Inventory", "read"), getLowStock);
router.get("/out-of-stock", requirePermission("Inventory", "read"), getOutOfStock);
router.get("/value", requirePermission("Inventory", "read"), getInventoryValue);
router.get("/", requirePermission("Inventory", "read"), getAllInventory);
router.patch("/:id/adjust", requirePermission("Inventory", "write"), validateParamsUUID(["id"]), validateBody(adjustInventorySchema), adjustInventory);

export default router;

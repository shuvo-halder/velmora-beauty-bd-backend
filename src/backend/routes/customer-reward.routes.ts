import express from "express";
import { requireAuth, requirePermission } from "../middlewares/auth";
import { validateParamsUUID } from "../middlewares/validation";
import { getCustomerRewards, assignCustomerReward, revokeCustomerReward } from "../controllers/customer-reward.controller";

const router = express.Router();
router.use(requireAuth, requirePermission("Customers", "read"));
router.get("/", getCustomerRewards);
router.post("/:customerId", requirePermission("Customers", "write"), validateParamsUUID(["customerId"]), assignCustomerReward);
router.patch("/:id/revoke", requirePermission("Customers", "write"), validateParamsUUID(["id"]), revokeCustomerReward);
export default router;

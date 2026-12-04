import { Router } from "express";
import { ArchiveController } from "../controllers/archive.controller";
import { requireAuth, requirePermission } from "../middlewares/auth";
import { validateParamsUUID } from "../middlewares/validation";

const router = Router();

// Protect all archive routes with authentication
router.use(requireAuth);

// GET /api/v1/archive?entityType=&page=&limit=&search=
router.get(
  "/",
  requirePermission("Settings", "read"),
  ArchiveController.listArchived
);

// PATCH /api/v1/archive/:entityType/:id/restore
router.patch(
  "/:entityType/:id/restore",
  requirePermission("Settings", "write"),
  validateParamsUUID(["id"]),
  ArchiveController.restoreEntity
);

// DELETE /api/v1/archive/:entityType/:id/purge?confirm=true
router.delete(
  "/:entityType/:id/purge",
  requirePermission("Settings", "write"),
  validateParamsUUID(["id"]),
  ArchiveController.purgeEntity
);

export default router;

import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { ArchiveService } from "../services/archive.service";

export class ArchiveController {
  public static listArchived = asyncHandler(async (req: Request, res: Response) => {
    const { entityType = "products", page = 1, limit = 20, search = "" } = req.query;

    const result = await ArchiveService.listArchived({
      entityType: String(entityType),
      page: parseInt(String(page), 10) || 1,
      limit: parseInt(String(limit), 10) || 20,
      search: String(search),
    });

    res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  });

  public static restoreEntity = asyncHandler(async (req: Request, res: Response) => {
    const { entityType, id } = req.params;

    const restored = await ArchiveService.restoreEntity(entityType, id);

    res.status(200).json({
      success: true,
      message: `${entityType.slice(0, 1).toUpperCase() + entityType.slice(1, -1)} restored successfully`,
      data: restored,
    });
  });

  public static purgeEntity = asyncHandler(async (req: Request, res: Response) => {
    const { entityType, id } = req.params;
    const confirm = req.query.confirm === "true";

    await ArchiveService.purgeEntity(entityType, id, confirm);

    res.status(200).json({
      success: true,
      message: `${entityType.slice(0, 1).toUpperCase() + entityType.slice(1, -1)} permanently purged`,
    });
  });
}

import { prisma } from "../config/db";
import { AppError } from "../utils/AppError";
import { logger } from "../config/logger";
import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary";
import { MediaUsageService } from "./media-usage.service";

export interface ListArchivedOptions {
  entityType?: "products" | "categories" | "media" | string;
  page?: number;
  limit?: number;
  search?: string;
}

export class ArchiveService {
  /**
   * List archived items with pagination and fast count metadata
   */
  public static async listArchived(options: ListArchivedOptions) {
    const entityType = (options.entityType || "products").toLowerCase();
    const page = Math.max(1, options.page || 1);
    const limit = Math.max(1, Math.min(100, options.limit || 20));
    const skip = (page - 1) * limit;
    const search = options.search?.trim();

    // Compute fast counts across all 3 tables concurrently
    const [productsCount, categoriesCount, mediaCount] = await Promise.all([
      prisma.product.count({ where: { deletedAt: { not: null } } }),
      prisma.category.count({ where: { deletedAt: { not: null } } }),
      prisma.mediaAsset.count({ where: { deletedAt: { not: null } } }),
    ]);

    let items: any[] = [];
    let total = 0;

    if (entityType === "categories") {
      const where: any = {
        deletedAt: { not: null },
      };
      if (search) {
        where.OR = [
          { name: { contains: search, mode: "insensitive" } },
          { slug: { contains: search, mode: "insensitive" } },
        ];
      }

      const [categories, filteredTotal] = await Promise.all([
        prisma.category.findMany({
          where,
          skip,
          take: limit,
          include: {
            parent: { select: { id: true, name: true } },
            _count: { select: { products: true, children: true } },
          },
          orderBy: { deletedAt: "desc" },
        }),
        search ? prisma.category.count({ where }) : Promise.resolve(categoriesCount),
      ]);

      total = filteredTotal;
      items = categories.map((c) => ({
        id: c.id,
        entityType: "categories",
        name: c.name,
        identifier: c.slug,
        thumbnail: c.image || null,
        archivedAt: c.deletedAt,
        createdAt: c.createdAt,
        metadata: {
          slug: c.slug,
          parentId: c.parentId,
          parentName: c.parent?.name || null,
          productsCount: c._count.products,
          childrenCount: c._count.children,
        },
      }));
    } else if (entityType === "media") {
      const where: any = {
        deletedAt: { not: null },
      };
      if (search) {
        where.OR = [
          { filename: { contains: search, mode: "insensitive" } },
          { originalFilename: { contains: search, mode: "insensitive" } },
          { altText: { contains: search, mode: "insensitive" } },
        ];
      }

      const [mediaList, filteredTotal] = await Promise.all([
        prisma.mediaAsset.findMany({
          where,
          skip,
          take: limit,
          orderBy: { deletedAt: "desc" },
        }),
        search ? prisma.mediaAsset.count({ where }) : Promise.resolve(mediaCount),
      ]);

      total = filteredTotal;
      items = mediaList.map((m) => ({
        id: m.id,
        entityType: "media",
        name: m.originalFilename || m.filename,
        identifier: m.publicId || m.filename,
        thumbnail: m.secureUrl || m.url,
        archivedAt: m.deletedAt,
        createdAt: m.createdAt,
        metadata: {
          size: m.size,
          mimeType: m.mimeType,
          folder: m.folder,
          url: m.secureUrl || m.url,
        },
      }));
    } else {
      // Default to "products"
      const where: any = {
        deletedAt: { not: null },
      };
      if (search) {
        where.OR = [
          { name: { contains: search, mode: "insensitive" } },
          { sku: { contains: search, mode: "insensitive" } },
          { slug: { contains: search, mode: "insensitive" } },
        ];
      }

      const [products, filteredTotal] = await Promise.all([
        prisma.product.findMany({
          where,
          skip,
          take: limit,
          include: {
            category: { select: { id: true, name: true, deletedAt: true } },
            images: { orderBy: { sortOrder: "asc" } },
            variants: { select: { id: true, sku: true, price: true } },
          },
          orderBy: { deletedAt: "desc" },
        }),
        search ? prisma.product.count({ where }) : Promise.resolve(productsCount),
      ]);

      total = filteredTotal;
      items = products.map((p) => {
        const primaryImg = p.images.find((i) => i.isPrimary) || p.images[0];
        const thumbnail = primaryImg?.secureUrl || primaryImg?.url || primaryImg?.imageUrl || p.ogImage || null;

        return {
          id: p.id,
          entityType: "products",
          name: p.name,
          identifier: p.sku || p.slug,
          thumbnail,
          archivedAt: p.deletedAt,
          createdAt: p.createdAt,
          metadata: {
            price: p.price ? Number(p.price) : 0,
            categoryId: p.categoryId,
            categoryName: p.category?.name || "Uncategorized",
            categoryArchived: Boolean(p.category?.deletedAt),
            variantsCount: p.variants.length,
          },
        };
      });
    }

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        counts: {
          products: productsCount,
          categories: categoriesCount,
          media: mediaCount,
        },
      },
    };
  }

  /**
   * Restore an archived entity back to active status
   */
  public static async restoreEntity(entityType: string, id: string) {
    const type = entityType.toLowerCase();

    if (type === "categories") {
      const category = await prisma.category.findFirst({
        where: { id, deletedAt: { not: null } },
        include: { parent: true },
      });

      if (!category) {
        throw new AppError("Archived category not found", 404, "NOT_FOUND");
      }

      // 1. Parent Category Check
      if (category.parentId && category.parent?.deletedAt !== null) {
        throw new AppError(
          `Cannot restore category because parent category '${category.parent?.name}' is archived. Restore the parent category first.`,
          409,
          "CONFLICT"
        );
      }

      // 2. Slug Conflict Check against active categories
      const slugConflict = await prisma.category.findFirst({
        where: { slug: category.slug, id: { not: id }, deletedAt: null },
      });
      if (slugConflict) {
        throw new AppError(
          `Cannot restore category: slug '${category.slug}' is already in use by active category '${slugConflict.name}'.`,
          409,
          "CONFLICT"
        );
      }

      // 3. Restore Category
      const restored = await prisma.category.update({
        where: { id },
        data: {
          deletedAt: null,
          isActive: true,
        },
      });

      return restored;
    }

    if (type === "media") {
      const media = await prisma.mediaAsset.findFirst({
        where: { id, deletedAt: { not: null } },
      });

      if (!media) {
        throw new AppError("Archived media asset not found", 404, "NOT_FOUND");
      }

      const restored = await prisma.mediaAsset.update({
        where: { id },
        data: {
          deletedAt: null,
        },
      });

      return restored;
    }

    if (type === "products") {
      const product = await prisma.product.findFirst({
        where: { id, deletedAt: { not: null } },
        include: {
          category: true,
          variants: true,
          images: true,
        },
      });

      if (!product) {
        throw new AppError("Archived product not found", 404, "NOT_FOUND");
      }

      // 1. Category Check: active product cannot belong to an archived category
      if (product.category.deletedAt !== null) {
        throw new AppError(
          `Cannot restore product because category '${product.category.name}' is archived. Restore the category first.`,
          409,
          "CONFLICT"
        );
      }

      // 2. Slug Conflict Check against active products
      const slugConflict = await prisma.product.findFirst({
        where: { slug: product.slug, id: { not: id }, deletedAt: null },
      });
      if (slugConflict) {
        throw new AppError(
          `Cannot restore product: slug '${product.slug}' is already in use by active product '${slugConflict.name}'.`,
          409,
          "CONFLICT"
        );
      }

      // 3. SKU Conflict Check across active variants
      for (const variant of product.variants) {
        const skuConflict = await prisma.productVariant.findFirst({
          where: { sku: variant.sku, id: { not: variant.id }, deletedAt: null },
          include: { product: { select: { name: true } } },
        });

        if (skuConflict) {
          throw new AppError(
            `Cannot restore variant: SKU '${variant.sku}' is already in use by active product '${skuConflict.product?.name || "Unknown"}'.`,
            409,
            "CONFLICT"
          );
        }
      }

      // 4. Atomic Transaction: Reactivate only rows whose deletedAt equals product.deletedAt
      const productDeleteDate = product.deletedAt!;

      const restoredProduct = await prisma.$transaction(async (tx) => {
        // Update product status = "Draft" and isActive = true
        const updated = await tx.product.update({
          where: { id },
          data: {
            deletedAt: null,
            status: "Draft",
            isActive: true,
          },
        });

        // Reactivate variants archived with the product
        await tx.productVariant.updateMany({
          where: {
            productId: id,
            deletedAt: productDeleteDate,
          },
          data: {
            deletedAt: null,
            isActive: true,
          },
        });

        // Reactivate images archived with the product
        await tx.productImage.updateMany({
          where: {
            productId: id,
            deletedAt: productDeleteDate,
          },
          data: {
            deletedAt: null,
          },
        });

        // Resolve variantIds for inventory reactivation
        const variants = await tx.productVariant.findMany({
          where: { productId: id },
          select: { id: true },
        });
        const variantIds = variants.map((v) => v.id);

        // Reactivate inventory rows archived with the product
        await tx.inventory.updateMany({
          where: {
            OR: [
              { productId: id },
              ...(variantIds.length > 0 ? [{ variantId: { in: variantIds } }] : []),
            ],
            deletedAt: productDeleteDate,
          },
          data: {
            deletedAt: null,
          },
        });

        return updated;
      });

      return restoredProduct;
    }

    throw new AppError(`Unsupported entityType '${entityType}'. Expected 'products', 'categories', or 'media'`, 400, "BAD_REQUEST");
  }

  /**
   * Permanently purge an archived entity and its database records
   */
  public static async purgeEntity(entityType: string, id: string, confirm: boolean) {
    if (!confirm) {
      throw new AppError("Permanent purge requires confirm=true query parameter", 400, "CONFIRMATION_REQUIRED");
    }

    const type = entityType.toLowerCase();

    if (type === "categories") {
      const category = await prisma.category.findFirst({
        where: { id, deletedAt: { not: null } },
        include: { images: true },
      });

      if (!category) {
        throw new AppError("Archived category not found for purge", 404, "NOT_FOUND");
      }

      // FK Check 1: Products assigned to category (active or archived)
      const productsCount = await prisma.product.count({
        where: { categoryId: id },
      });
      if (productsCount > 0) {
        throw new AppError(
          `Cannot permanently purge category because ${productsCount} product(s) are assigned to it. Reassign or purge those products first.`,
          409,
          "CONFLICT"
        );
      }

      // FK Check 2: Subcategories referencing this category
      const childrenCount = await prisma.category.count({
        where: { parentId: id },
      });
      if (childrenCount > 0) {
        throw new AppError(
          `Cannot permanently purge category because ${childrenCount} subcategory(ies) reference it as parent.`,
          409,
          "CONFLICT"
        );
      }

      // Collect Cloudinary public IDs for post-commit destruction
      const publicIdsToDestroy = category.images
        .map((img) => img.cloudinaryPublicId)
        .filter(Boolean) as string[];

      // Database Transaction
      await prisma.$transaction(async (tx) => {
        await tx.categoryImage.deleteMany({ where: { categoryId: id } });
        await tx.category.delete({ where: { id } });
      });

      // Post-Commit Cloudinary Cleanup
      for (const pubId of publicIdsToDestroy) {
        if (pubId && !pubId.startsWith("local_") && isCloudinaryConfigured()) {
          try {
            await cloudinary.uploader.destroy(pubId);
          } catch (err: any) {
            logger.error(`[ArchiveService] Failed to destroy Cloudinary category image ${pubId}:`, err);
          }
        }
      }

      return { purged: true };
    }

    if (type === "media") {
      const media = await prisma.mediaAsset.findFirst({
        where: { id, deletedAt: { not: null } },
      });

      if (!media) {
        throw new AppError("Archived media asset not found for purge", 404, "NOT_FOUND");
      }

      // FK Check 1: BlogPost featuredImageId
      const blogPostsCount = await prisma.blogPost.count({
        where: { featuredImageId: id },
      });
      if (blogPostsCount > 0) {
        throw new AppError(
          `Cannot permanently purge media asset because it is referenced as featured image by ${blogPostsCount} blog post(s).`,
          409,
          "CONFLICT"
        );
      }

      // FK Check 2: Safe Media Usage Detection
      const usage = await MediaUsageService.checkAssetUsage(id, media);
      if (usage.used) {
        throw new AppError(
          `Cannot permanently purge media asset because it is referenced by ${usage.referenceCount} active or archived item(s).`,
          409,
          "CONFLICT"
        );
      }

      const publicId = media.cloudinaryPublicId || media.publicId;

      // Database Transaction
      await prisma.$transaction(async (tx) => {
        await tx.mediaAsset.delete({ where: { id } });
      });

      // Post-Commit Cloudinary Cleanup
      if (publicId && !publicId.startsWith("local_") && isCloudinaryConfigured()) {
        try {
          await cloudinary.uploader.destroy(publicId);
        } catch (err: any) {
          logger.error(`[ArchiveService] Failed to destroy Cloudinary media asset ${publicId}:`, err);
        }
      }

      return { purged: true };
    }

    if (type === "products") {
      const product = await prisma.product.findFirst({
        where: { id, deletedAt: { not: null } },
        include: {
          variants: true,
          images: true,
        },
      });

      if (!product) {
        throw new AppError("Archived product not found for purge", 404, "NOT_FOUND");
      }

      const variantIds = product.variants.map((v) => v.id);
      const imageIds = product.images.map((i) => i.id);

      // FK Check 1: OrderItem (Historical financial line items cannot be purged)
      const orderItemsCount = await prisma.orderItem.count({
        where: {
          OR: [
            { productId: id },
            ...(variantIds.length > 0 ? [{ productVariantId: { in: variantIds } }] : []),
          ],
        },
      });
      if (orderItemsCount > 0) {
        throw new AppError(
          `Cannot permanently purge product because it is referenced in ${orderItemsCount} historical customer order item(s). Financial order history must be preserved for tax and accounting compliance.`,
          409,
          "CONFLICT"
        );
      }

      // FK Check 2: ShipmentItem
      const shipmentItemsCount = await prisma.shipmentItem.count({
        where: {
          OR: [
            { orderItem: { productId: id } },
            ...(imageIds.length > 0 ? [{ productImageId: { in: imageIds } }] : []),
          ],
        },
      });
      if (shipmentItemsCount > 0) {
        throw new AppError(
          `Cannot permanently purge product because ${shipmentItemsCount} shipment item(s) reference it.`,
          409,
          "CONFLICT"
        );
      }

      // FK Check 3: ReturnItem
      const returnItemsCount = await prisma.returnItem.count({
        where: {
          OR: [
            { orderItem: { productId: id } },
            ...(imageIds.length > 0 ? [{ productImageId: { in: imageIds } }] : []),
          ],
        },
      });
      if (returnItemsCount > 0) {
        throw new AppError(
          `Cannot permanently purge product because ${returnItemsCount} return item(s) reference it.`,
          409,
          "CONFLICT"
        );
      }

      // Collect Cloudinary public IDs for post-commit destruction
      const publicIdsToDestroy = product.images
        .map((img) => img.publicId || img.cloudinaryPublicId)
        .filter(Boolean) as string[];

      // Database Transaction: Purge all child records in correct relational order
      await prisma.$transaction(async (tx) => {
        // Delete inventories
        await tx.inventory.deleteMany({
          where: {
            OR: [
              { productId: id },
              ...(variantIds.length > 0 ? [{ variantId: { in: variantIds } }] : []),
            ],
          },
        });

        // Delete product auxiliary records
        await tx.productTag.deleteMany({ where: { productId: id } });
        await tx.productFaq.deleteMany({ where: { productId: id } });
        await tx.cartItem.deleteMany({ where: { productId: id } });
        await tx.wishlistItem.deleteMany({ where: { productId: id } });
        await tx.review.deleteMany({ where: { productId: id } });

        // Delete variant attribute mappings and images
        if (variantIds.length > 0) {
          await tx.variantAttributeValue.deleteMany({
            where: { variantId: { in: variantIds } },
          });
        }
        await tx.productImage.deleteMany({ where: { productId: id } });
        await tx.productVariant.deleteMany({ where: { productId: id } });

        // Delete product
        await tx.product.delete({ where: { id } });
      });

      // Post-Commit Cloudinary Cleanup
      for (const pubId of publicIdsToDestroy) {
        if (pubId && !pubId.startsWith("local_") && isCloudinaryConfigured()) {
          try {
            await cloudinary.uploader.destroy(pubId);
          } catch (err: any) {
            logger.error(`[ArchiveService] Failed to destroy Cloudinary product image ${pubId}:`, err);
          }
        }
      }

      return { purged: true };
    }

    throw new AppError(`Unsupported entityType '${entityType}'. Expected 'products', 'categories', or 'media'`, 400, "BAD_REQUEST");
  }
}

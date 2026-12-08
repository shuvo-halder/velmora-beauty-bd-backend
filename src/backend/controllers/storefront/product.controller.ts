import { Request, Response } from "express";
import { storefrontProductService } from "../../services/storefront/product.service";

// Simple async handler to avoid try/catch blocks
const asyncHandler = (fn: any) => (req: Request, res: Response, next: any) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export const getProducts = asyncHandler(async (req: Request, res: Response) => {
  const {
    page,
    limit,
    q,
    category,
    brand,
    min_price,
    max_price,
    inStock,
    minRating,
    sort
  } = req.query;

  const options = {
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? parseInt(limit as string, 10) : 20,
    search: q as string,
    category: category as string,
    brand: brand as string,
    minPrice: min_price !== undefined ? Number(min_price) : undefined,
    maxPrice: max_price !== undefined ? Number(max_price) : undefined,
    inStock: inStock === "true",
    minRating: minRating !== undefined ? Number(minRating) : undefined,
    sort: sort as string,
  };

  const result = await storefrontProductService.getProducts(options);

  res.json(result);
});

export const getProductBySlug = asyncHandler(async (req: Request, res: Response) => {
  const { slug } = req.params;
  const product = await storefrontProductService.getProductBySlug(slug);

  if (!product) {
    return res.status(404).json({ success: false, message: "Product not found" });
  }

  res.json({ data: product });
});



import { Router } from "express";
import { z } from "zod";
import { Product } from "../models/Product.js";
import { requireAdmin } from "../middleware/adminAuth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";
import { routeParam } from "../utils/routeParam.js";

const inventoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(24),
  search: z.string().trim().max(100).optional(),
  stock: z.enum(["all", "low", "out"]).default("all"),
  threshold: z.coerce.number().int().min(1).max(1_000_000).default(5),
});
const adjustmentSchema = z.object({
  adjustment: z.number().int().min(-1_000_000).max(1_000_000).refine((value) => value !== 0),
});

export const inventoryRouter = Router();
inventoryRouter.use(requireAdmin);

inventoryRouter.get(
  "/",
  asyncHandler(async (request, response) => {
    const query = inventoryQuerySchema.parse(request.query);
    const filter: Record<string, unknown> = { status: "active" };
    if (query.stock === "out") filter.stockQuantity = 0;
    if (query.stock === "low") filter.stockQuantity = { $gt: 0, $lte: query.threshold };
    if (query.search) filter.$text = { $search: query.search };
    const [items, total] = await Promise.all([
      Product.find(filter)
        .sort({ stockQuantity: 1, name: 1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean(),
      Product.countDocuments(filter),
    ]);
    response.json({
      items,
      pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
      lowStockThreshold: query.threshold,
    });
  }),
);

inventoryRouter.patch(
  "/:id",
  asyncHandler(async (request, response) => {
    const { adjustment } = adjustmentSchema.parse(request.body);
    const id = routeParam(request.params.id);
    const stockConstraint = adjustment < 0
      ? { stockQuantity: { $gte: -adjustment } }
      : { stockQuantity: { $lte: 1_000_000 - adjustment } };
    const product = await Product.findOneAndUpdate(
      { _id: id, ...stockConstraint },
      { $inc: { stockQuantity: adjustment } },
      { new: true, runValidators: true },
    );
    if (!product) {
      if (!(await Product.exists({ _id: id }))) {
        throw new HttpError(404, "Product not found.", "PRODUCT_NOT_FOUND");
      }
      throw new HttpError(
        409,
        adjustment < 0 ? "The adjustment would make stock negative." : "The adjustment exceeds the stock limit.",
        "INVALID_STOCK_ADJUSTMENT",
      );
    }
    response.json({ product });
  }),
);

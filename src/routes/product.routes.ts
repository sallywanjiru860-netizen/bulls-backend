import { Router } from "express";
import { requireAdmin } from "../middleware/adminAuth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { Product } from "../models/Product.js";
import {
  createProductSchema,
  productListQuerySchema,
  updateProductSchema,
} from "../schemas/product.schema.js";
import {
  archiveProduct,
  createProduct,
  getPublicProduct,
  listProducts,
  updateProduct,
} from "../services/product.service.js";
import { routeParam } from "../utils/routeParam.js";

export const productRouter = Router();

productRouter.get(
  "/categories",
  asyncHandler(async (_request, response) => {
    const categories = await Product.distinct("category", { status: "active" });
    response.json({ items: categories.sort((left, right) => left.localeCompare(right)) });
  }),
);

productRouter.get(
  "/",
  asyncHandler(async (request, response) => {
    const query = productListQuerySchema.parse(request.query);
    response.json(await listProducts(query));
  }),
);

productRouter.get(
  "/:slug",
  asyncHandler(async (request, response) => {
    response.json({ product: await getPublicProduct(routeParam(request.params.slug, "slug")) });
  }),
);

export const adminProductRouter = Router();
adminProductRouter.use(requireAdmin);

adminProductRouter.get(
  "/",
  asyncHandler(async (request, response) => {
    const query = productListQuerySchema.parse(request.query);
    response.json(await listProducts(query, true));
  }),
);

adminProductRouter.post(
  "/",
  asyncHandler(async (request, response) => {
    const product = await createProduct(createProductSchema.parse(request.body));
    response.status(201).json({ product });
  }),
);

adminProductRouter.patch(
  "/:id",
  asyncHandler(async (request, response) => {
    const input = updateProductSchema.parse(request.body);
    response.json({ product: await updateProduct(routeParam(request.params.id), input) });
  }),
);

adminProductRouter.delete(
  "/:id",
  asyncHandler(async (request, response) => {
    response.json({ product: await archiveProduct(routeParam(request.params.id)) });
  }),
);

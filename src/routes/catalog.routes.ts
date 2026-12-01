import { Router, text } from "express";
import { z } from "zod";
import { requireAdmin } from "../middleware/adminAuth.js";
import { importCatalogProducts, previewCatalog } from "../services/catalog.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";
import { createProductSchema } from "../schemas/product.schema.js";

const importSchema = z.object({
  items: z.array(createProductSchema).min(1).max(500),
});

export const catalogRouter = Router();
catalogRouter.use(requireAdmin);
catalogRouter.use(text({ type: "text/plain", limit: "2mb" }));

catalogRouter.post(
  "/preview",
  asyncHandler(async (request, response) => {
    const format = request.header("x-catalog-format");
    if (format !== "csv" && format !== "json") {
      throw new HttpError(400, "Choose a CSV or JSON catalog file.", "INVALID_CATALOG_FORMAT");
    }
    if (typeof request.body !== "string") {
      throw new HttpError(400, "The catalog upload must contain text.", "INVALID_CATALOG_BODY");
    }
    response.json(previewCatalog(request.body, format));
  }),
);

catalogRouter.post(
  "/import",
  asyncHandler(async (request, response) => {
    if (typeof request.body !== "string") {
      throw new HttpError(400, "The catalog import must contain JSON.", "INVALID_CATALOG_BODY");
    }
    let body: unknown;
    try {
      body = JSON.parse(request.body) as unknown;
    } catch {
      throw new HttpError(400, "The catalog import payload is invalid JSON.", "INVALID_CATALOG_JSON");
    }
    const { items } = importSchema.parse(body);
    response.status(201).json(await importCatalogProducts(items));
  }),
);

import { Product } from "../models/Product.js";
import { HttpError } from "../utils/HttpError.js";
import type { createProductSchema, updateProductSchema } from "../schemas/product.schema.js";
import type { z } from "zod";
import type { SortOrder } from "mongoose";

type CreateProductInput = z.infer<typeof createProductSchema>;
type UpdateProductInput = z.infer<typeof updateProductSchema>;

export function createProductSlug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function listProducts(query: {
  page: number;
  limit: number;
  category?: string;
  search?: string;
  featured?: "true" | "false";
  sort: "newest" | "price_asc" | "price_desc" | "name";
  status?: "draft" | "active" | "archived";
}, includeUnpublished = false) {
  const filter: Record<string, unknown> = {};
  filter.status = includeUnpublished ? query.status ?? { $in: ["draft", "active", "archived"] } : "active";
  if (query.category) filter.category = query.category;
  if (query.featured !== undefined) filter.featured = query.featured === "true";
  if (query.search) filter.$text = { $search: query.search };

  const sort: Record<string, SortOrder> = {
    newest: { createdAt: -1 as const },
    price_asc: { priceKes: 1 as const },
    price_desc: { priceKes: -1 as const },
    name: { name: 1 as const },
  }[query.sort];
  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort(sort)
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    Product.countDocuments(filter),
  ]);
  return {
    items: products,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}

export async function getPublicProduct(slug: string) {
  const product = await Product.findOne({ slug, status: "active" }).lean();
  if (!product) throw new HttpError(404, "Product not found.", "PRODUCT_NOT_FOUND");
  return product;
}

export async function createProduct(input: CreateProductInput) {
  return Product.create({
    ...input,
    slug: input.slug ?? createProductSlug(input.name),
  });
}

export async function updateProduct(id: string, input: UpdateProductInput) {
  const product = await Product.findById(id);
  if (!product) throw new HttpError(404, "Product not found.", "PRODUCT_NOT_FOUND");

  const updates = { ...input };
  if (updates.name && !updates.slug) updates.slug = createProductSlug(updates.name);
  const price = updates.priceKes ?? product.priceKes;
  const compareAtPrice = updates.compareAtPriceKes ?? product.compareAtPriceKes;
  if (compareAtPrice != null && compareAtPrice <= price) {
    throw new HttpError(
      400,
      "The original price must be greater than the current price.",
      "INVALID_COMPARE_PRICE",
    );
  }
  product.set(updates);
  await product.save();
  return product;
}

export async function archiveProduct(id: string) {
  const product = await Product.findByIdAndUpdate(
    id,
    { $set: { status: "archived", featured: false } },
    { new: true, runValidators: true },
  );
  if (!product) throw new HttpError(404, "Product not found.", "PRODUCT_NOT_FOUND");
  return product;
}

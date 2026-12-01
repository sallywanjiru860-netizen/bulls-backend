import { z } from "zod";
import { uploadedMediaUrlSchema } from "./uploaded-media.schema.js";

const productFields = {
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(140)
    .optional(),
  description: z.string().trim().min(1).max(5000),
  category: z.string().trim().min(1).max(80),
  sku: z.string().trim().toUpperCase().min(1).max(64).optional(),
  priceKes: z.number().int().min(1).max(10_000_000),
  compareAtPriceKes: z.number().int().min(1).max(10_000_000).optional(),
  stockQuantity: z.number().int().min(0).max(1_000_000),
  images: z.array(z.union([z.string().url().max(2048), uploadedMediaUrlSchema])).max(10).default([]),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).default([]),
  status: z.enum(["draft", "active", "archived"]).default("draft"),
  featured: z.boolean().default(false),
};

const productObjectSchema = z.object(productFields);

export const createProductSchema = productObjectSchema.superRefine((product, context) => {
  if (
    product.compareAtPriceKes !== undefined &&
    product.compareAtPriceKes <= product.priceKes
  ) {
    context.addIssue({
      code: "custom",
      path: ["compareAtPriceKes"],
      message: "The original price must be greater than the current price.",
    });
  }
});

export const updateProductSchema = productObjectSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

export const productListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(24),
  category: z.string().trim().max(80).optional(),
  search: z.string().trim().max(100).optional(),
  featured: z.enum(["true", "false"]).optional(),
  status: z.enum(["draft", "active", "archived"]).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc", "name"]).default("newest"),
});

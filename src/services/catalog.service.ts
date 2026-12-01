import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { z } from "zod";
import { Product } from "../models/Product.js";
import { createProductSchema } from "../schemas/product.schema.js";
import { uploadedMediaUrlSchema } from "../schemas/uploaded-media.schema.js";
import { createProductSlug } from "./product.service.js";
import { HttpError } from "../utils/HttpError.js";

type CatalogProduct = z.infer<typeof createProductSchema>;

const aliases: Record<string, string[]> = {
  name: ["name", "title", "productname", "producttitle"],
  slug: ["slug", "handle"],
  description: ["description", "body", "details", "longdescription"],
  category: ["category", "producttype", "productcategory", "type"],
  sku: ["sku", "sellersku", "variantsku", "itemsku"],
  priceKes: ["pricekes", "price", "retailprice", "sellingprice"],
  compareAtPriceKes: ["compareatpricekes", "compareatprice", "originalprice", "listprice"],
  stockQuantity: ["stockquantity", "stock", "quantity", "inventory", "inventoryquantity"],
  availability: ["availability", "stockstatus"],
  images: ["images", "image", "imageurl", "imagelink", "imageurls", "photourl"],
  tags: ["tags", "labels"],
};

function normalizedKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseCsv(text: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index] ?? "";
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (quoted) throw new HttpError(400, "The CSV contains an unclosed quoted field.", "INVALID_CATALOG_CSV");
  row.push(field.replace(/\r$/, ""));
  if (row.some((cell) => cell.trim())) rows.push(row);
  if (rows.length < 2) {
    throw new HttpError(400, "The CSV must include a header row and at least one product.", "EMPTY_CATALOG");
  }

  const headerRow = rows[0];
  if (!headerRow) {
    throw new HttpError(400, "The CSV header row is missing.", "INVALID_CATALOG_HEADERS");
  }
  const headers = headerRow.map((header) => normalizedKey(header.trim()));
  if (headers.some((header) => !header)) {
    throw new HttpError(400, "Every CSV column needs a header.", "INVALID_CATALOG_HEADERS");
  }
  return rows.slice(1).map((cells) =>
    Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])),
  );
}

function parseJson(text: string): unknown[] {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, "The catalog file is not valid JSON.", "INVALID_CATALOG_JSON");
  }

  if (Array.isArray(value)) return value;
  if (typeof value === "object" && value !== null) {
    const catalog = value as Record<string, unknown>;
    const records = catalog.products ?? catalog.items;
    if (Array.isArray(records)) return records;
  }
  throw new HttpError(
    400,
    "JSON must be an array of products or an object containing a products or items array.",
    "INVALID_CATALOG_SHAPE",
  );
}

function getValue(record: Record<string, unknown>, key: string): unknown {
  const matchingAliases = aliases[key] ?? [key];
  for (const [field, value] of Object.entries(record)) {
    if (matchingAliases.includes(normalizedKey(field)) && value !== undefined && value !== null && value !== "") {
      return value;
    }
  }
  return undefined;
}

function parseKes(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return undefined;
  if (/[€£$]|(?:USD|EUR|GBP|UGX|TZS)\b/i.test(value)) return undefined;
  const amount = Number(value.replace(/(?:KES|KSH|KSHS)\s*/gi, "").replace(/[,\s]/g, ""));
  return Number.isFinite(amount) ? amount : undefined;
}

function parseCount(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return undefined;
  const count = Number(value.replace(/[,\s]/g, ""));
  return Number.isFinite(count) ? count : undefined;
}

function parseList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value !== "string" || !value.trim()) return [];
  return value.split(/[|;]/).map((item) => item.trim()).filter(Boolean);
}

function normalizeRecord(
  record: unknown,
  row: number,
): { item?: CatalogProduct; issue?: { row: number; message: string } } {
  if (typeof record !== "object" || record === null || Array.isArray(record)) {
    return { issue: { row, message: "Each product must be an object with named fields." } };
  }
  const fields = record as Record<string, unknown>;
  const name = getValue(fields, "name");
  const sourceSlug = getValue(fields, "slug");
  const price = parseKes(getValue(fields, "priceKes"));
  const availability = String(getValue(fields, "availability") ?? "").toLowerCase();
  const importedStock = parseCount(getValue(fields, "stockQuantity"));
  const images = parseList(getValue(fields, "images"));
  const insecureImage = images.find((image) => {
    if (uploadedMediaUrlSchema.safeParse(image).success) return false;
    try {
      return new URL(image).protocol !== "https:";
    } catch {
      return true;
    }
  });
  if (insecureImage) {
    return { issue: { row, message: "images: use HTTPS image URLs or valid uploaded media paths." } };
  }
  const stockQuantity = importedStock ?? (
    availability === "in stock" || availability === "available" ? 1 :
      availability === "out of stock" || availability === "unavailable" ? 0 : 0
  );
  const value = {
    name: typeof name === "string" ? name : "",
    ...(typeof sourceSlug === "string" && createProductSlug(sourceSlug)
      ? { slug: createProductSlug(sourceSlug) }
      : {}),
    description: String(getValue(fields, "description") ?? name ?? ""),
    category: String(getValue(fields, "category") ?? "Imported"),
    ...(getValue(fields, "sku") !== undefined ? { sku: String(getValue(fields, "sku")) } : {}),
    priceKes: price,
    ...(getValue(fields, "compareAtPriceKes") !== undefined
      ? { compareAtPriceKes: parseKes(getValue(fields, "compareAtPriceKes")) }
      : {}),
    stockQuantity,
    images,
    tags: parseList(getValue(fields, "tags")),
    status: "draft" as const,
    featured: false,
  };
  const parsed = createProductSchema.safeParse(value);
  if (!parsed.success) {
    return {
      issue: {
        row,
        message: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "),
      },
    };
  }
  return { item: parsed.data };
}

export function previewCatalog(text: string, format: "csv" | "json") {
  const records = format === "csv" ? parseCsv(text) : parseJson(text);
  if (records.length > 500) {
    throw new HttpError(400, "Import no more than 500 products at a time.", "CATALOG_TOO_LARGE");
  }
  const items: CatalogProduct[] = [];
  const issues: Array<{ row: number; message: string }> = [];
  records.forEach((record, index) => {
    const result = normalizeRecord(record, format === "csv" ? index + 2 : index + 1);
    if (result.item) items.push(result.item);
    if (result.issue) issues.push(result.issue);
  });
  return { items, issues, totalRows: records.length };
}

export async function importCatalogProducts(items: CatalogProduct[]) {
  const session = await mongoose.startSession();
  try {
    const result = await session.withTransaction(async () => {
      const baseSlug = (item: CatalogProduct) =>
        item.slug ?? (
          createProductSlug(item.name) ||
          `product-${createHash("sha256").update(item.name).digest("hex").slice(0, 8)}`
        );
      const skuList = items.flatMap((item) => item.sku ? [item.sku] : []);
      const slugList = items.flatMap((item) => {
        const base = baseSlug(item);
        const skuSuffix = item.sku ? createProductSlug(item.sku) : "";
        return skuSuffix && skuSuffix !== base ? [base, `${base}-${skuSuffix}`] : [base];
      });
      const existingFilters: Array<Record<string, unknown>> = [];
      if (skuList.length) existingFilters.push({ sku: { $in: skuList } });
      if (slugList.length) existingFilters.push({ slug: { $in: slugList } });
      const existing = existingFilters.length
        ? await Product.find({ $or: existingFilters }).select("sku slug").session(session).lean()
        : [];
      const knownSkus = new Set(existing.map((product) => product.sku).filter((sku): sku is string => Boolean(sku)));
      const knownSlugs = new Set(existing.map((product) => product.slug));
      const added: string[] = [];
      const skipped: string[] = [];

      for (const item of items) {
        if ((item.sku && knownSkus.has(item.sku)) || (item.slug && knownSlugs.has(item.slug))) {
          skipped.push(item.name);
          continue;
        }

        const productSlug = baseSlug(item);
        const skuSuffix = item.sku ? createProductSlug(item.sku) : "";
        const slug = knownSlugs.has(productSlug) && skuSuffix
          ? `${productSlug}-${skuSuffix}`
          : productSlug;
        if (!slug || knownSlugs.has(slug)) {
          skipped.push(item.name);
          continue;
        }

        const product = new Product({
          ...item,
          slug,
          status: "draft",
          featured: false,
        });
        await product.save({ session });
        if (item.sku) knownSkus.add(item.sku);
        knownSlugs.add(slug);
        added.push(product.name);
      }
      return { added, skipped };
    });
    if (!result) throw new Error("Catalog import transaction did not return a result.");
    return { imported: result.added.length, skipped: result.skipped.length, skippedNames: result.skipped };
  } finally {
    await session.endSession();
  }
}

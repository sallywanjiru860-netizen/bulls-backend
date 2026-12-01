import assert from "node:assert/strict";
import { test } from "node:test";
import { previewCatalog } from "./catalog.service.js";

test("previews quoted CSV product fields and normalizes a Meta-style feed", () => {
  const result = previewCatalog(
    'title,description,product_type,price,availability,image_link,sku\n"Silk, linen dress","Soft ""linen"" dress",Dresses,"KES 4,200.00",in stock,https://example.com/dress.jpg,SKU-7',
    "csv",
  );

  assert.equal(result.totalRows, 1);
  assert.deepEqual(result.issues, []);
  assert.equal(result.items[0]?.name, "Silk, linen dress");
  assert.equal(result.items[0]?.description, 'Soft "linen" dress');
  assert.equal(result.items[0]?.priceKes, 4200);
  assert.equal(result.items[0]?.stockQuantity, 1);
  assert.equal(result.items[0]?.status, "draft");
});

test("previews JSON catalogs and reports rows with invalid prices", () => {
  const result = previewCatalog(
    JSON.stringify({
      products: [
        { name: "Leather bag", priceKes: 2500, category: "Bags", images: ["https://example.com/bag.jpg"] },
        { name: "Imported item", price: "USD 25", category: "Accessories" },
      ],
    }),
    "json",
  );

  assert.equal(result.items.length, 1);
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0]?.row, 2);
  assert.match(result.issues[0]?.message ?? "", /priceKes/);
});

test("rejects insecure catalog image URLs", () => {
  const result = previewCatalog(
    JSON.stringify([{ name: "Leather bag", priceKes: 2500, images: ["http://example.com/bag.jpg"] }]),
    "json",
  );

  assert.equal(result.items.length, 0);
  assert.match(result.issues[0]?.message ?? "", /HTTPS image URLs/);
});

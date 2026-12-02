import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SITE_CONTENT } from "../config/siteContent.js";
import { createProductSchema } from "./product.schema.js";
import { siteContentSchema } from "./site-content.schema.js";

test("default site content passes the admin content schema", () => {
  assert.equal(siteContentSchema.safeParse(DEFAULT_SITE_CONTENT).success, true);
});

test("site content only accepts HTTPS image URLs or uploaded media paths", () => {
  const invalid = structuredClone(DEFAULT_SITE_CONTENT);
  invalid.branding.logoUrl = "javascript:alert(1)";
  assert.equal(siteContentSchema.safeParse(invalid).success, false);

  const uploaded = structuredClone(DEFAULT_SITE_CONTENT);
  uploaded.branding.logoUrl = "/api/media/0123456789abcdef01234567";
  assert.equal(siteContentSchema.safeParse(uploaded).success, true);
});

test("hero image galleries accept up to 12 images and preserve legacy single-image content", () => {
  const gallery = structuredClone(DEFAULT_SITE_CONTENT);
  gallery.images.heroImages = Array.from(
    { length: 12 },
    () => "/api/media/0123456789abcdef01234567",
  );
  assert.equal(siteContentSchema.safeParse(gallery).success, true);

  gallery.images.heroImages.push("/api/media/0123456789abcdef01234567");
  assert.equal(siteContentSchema.safeParse(gallery).success, false);

  const legacy = structuredClone(DEFAULT_SITE_CONTENT);
  delete (legacy.images as Partial<typeof legacy.images>).heroImages;
  assert.equal(siteContentSchema.safeParse(legacy).success, true);
});

test("footer image galleries accept up to 12 images and preserve legacy single-image content", () => {
  const gallery = structuredClone(DEFAULT_SITE_CONTENT);
  gallery.images.footerImages = Array.from(
    { length: 12 },
    () => "/api/media/0123456789abcdef01234567",
  );
  assert.equal(siteContentSchema.safeParse(gallery).success, true);

  gallery.images.footerImages.push("/api/media/0123456789abcdef01234567");
  assert.equal(siteContentSchema.safeParse(gallery).success, false);

  const legacy = structuredClone(DEFAULT_SITE_CONTENT);
  delete (legacy.images as Partial<typeof legacy.images>).footerImages;
  assert.equal(siteContentSchema.safeParse(legacy).success, true);
});

test("shop hero image accepts uploaded media and defaults for legacy content", () => {
  const legacy = structuredClone(DEFAULT_SITE_CONTENT);
  delete (legacy.images as Partial<typeof legacy.images>).shopHero;
  assert.equal(siteContentSchema.parse(legacy).images.shopHero, "");

  const uploaded = structuredClone(DEFAULT_SITE_CONTENT);
  uploaded.images.shopHero = "/api/media/0123456789abcdef01234567";
  assert.equal(siteContentSchema.safeParse(uploaded).success, true);
});

test("product images accept uploaded media URLs", () => {
  const product = createProductSchema.safeParse({
    name: "Sample product",
    description: "A sample description.",
    category: "Accessories",
    priceKes: 500,
    stockQuantity: 2,
    images: ["/api/media/0123456789abcdef01234567"],
  });
  assert.equal(product.success, true);
});

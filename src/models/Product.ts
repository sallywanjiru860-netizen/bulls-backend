import { Schema, model, type InferSchemaType } from "mongoose";

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    description: { type: String, required: true, maxlength: 5000 },
    category: { type: String, required: true, trim: true, maxlength: 80, index: true },
    sku: { type: String, trim: true, uppercase: true, maxlength: 64, sparse: true, unique: true },
    priceKes: { type: Number, required: true, min: 1 },
    compareAtPriceKes: { type: Number, min: 1 },
    stockQuantity: { type: Number, required: true, min: 0, default: 0 },
    images: {
      type: [{ type: String, trim: true, maxlength: 2048 }],
      validate: {
        validator: (images: string[]) => images.length <= 10,
        message: "A product can have at most 10 images.",
      },
      default: [],
    },
    tags: { type: [{ type: String, trim: true, lowercase: true, maxlength: 32 }], default: [] },
    status: {
      type: String,
      enum: ["draft", "active", "archived"],
      default: "draft",
      index: true,
    },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false },
);

productSchema.index({ status: 1, category: 1, createdAt: -1 });
productSchema.index({ status: 1, featured: -1, createdAt: -1 });
productSchema.index({ status: 1, stockQuantity: 1, name: 1 });
productSchema.index({ name: "text", description: "text", tags: "text" });

export type ProductDocument = InferSchemaType<typeof productSchema>;
export const Product = model("Product", productSchema);

import { Schema, model, type InferSchemaType } from "mongoose";

const orderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    slug: { type: String, required: true },
    image: { type: String, default: "" },
    unitPriceKes: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    accessTokenHash: { type: String, required: true, select: false },
    customer: {
      name: { type: String, required: true, maxlength: 120 },
      email: { type: String, default: "" },
      phone: { type: String, required: true },
    },
    fulfillment: {
      method: { type: String, enum: ["delivery", "pickup"], required: true },
      address: { type: String, default: "" },
      notes: { type: String, default: "", maxlength: 500 },
    },
    items: { type: [orderItemSchema], required: true },
    subtotalKes: { type: Number, required: true, min: 1 },
    deliveryFeeKes: { type: Number, required: true, min: 0 },
    totalKes: { type: Number, required: true, min: 1 },
    paymentMethod: { type: String, enum: ["mpesa", "pay_on_delivery"], required: true },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
      index: true,
    },
    status: {
      type: String,
      enum: [
        "pending_payment",
        "confirmed",
        "processing",
        "ready_for_pickup",
        "shipped",
        "completed",
        "cancelled",
        "expired",
      ],
      required: true,
      index: true,
    },
    expiresAt: { type: Date },
    inventoryReleasedAt: { type: Date },
    mpesaPhone: { type: String, default: "" },
    mpesaCheckoutRequestId: { type: String, sparse: true, unique: true },
    mpesaMerchantRequestId: { type: String, default: "" },
    mpesaReceipt: { type: String, default: "" },
    mpesaAmountKes: { type: Number },
    mpesaRequestAt: { type: Date },
    mpesaResultCode: { type: Number },
    customerMessage: { type: String, default: "" },
  },
  { timestamps: true, versionKey: false },
);

orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ status: 1, expiresAt: 1 });
orderSchema.index({ "customer.phone": 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });

export type OrderDocument = InferSchemaType<typeof orderSchema>;
export const Order = model("Order", orderSchema);

import { Schema, model, type InferSchemaType } from "mongoose";

const storeSettingsSchema = new Schema(
  {
    key: { type: String, default: "store", unique: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: "", maxlength: 2000 },
    email: { type: String, default: "" },
    phone: { type: String, default: "" },
    whatsapp: { type: String, default: "" },
    address: { type: String, default: "", maxlength: 500 },
    announcement: { type: String, default: "", maxlength: 300 },
    siteContent: { type: Schema.Types.Mixed },
    deliveryFeeKes: { type: Number, min: 0, default: 0 },
    freeDeliveryFromKes: { type: Number, min: 0 },
    pickupEnabled: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false },
);

export type StoreSettingsDocument = InferSchemaType<typeof storeSettingsSchema>;
export const StoreSettings = model("StoreSettings", storeSettingsSchema);

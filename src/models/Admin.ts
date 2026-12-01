import { Schema, model, type InferSchemaType } from "mongoose";

const adminSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    tokenVersion: { type: Number, default: 0 },
    role: { type: String, enum: ["owner", "admin"], default: "admin" },
  },
  { timestamps: true, versionKey: false },
);

export type AdminDocument = InferSchemaType<typeof adminSchema>;
export const Admin = model("Admin", adminSchema);

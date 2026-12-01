import { Schema, model } from "mongoose";

const registrationStateSchema = new Schema(
  {
    key: { type: String, default: "admin-registration", unique: true, immutable: true },
    tokenHash: { type: String },
    tokenExpiresAt: { type: Date },
    registrationCompletedAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

export const RegistrationState = model("RegistrationState", registrationStateSchema);

import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { Admin } from "../models/Admin.js";
import { RegistrationState } from "../models/RegistrationState.js";
import { HttpError } from "../utils/HttpError.js";
import { closeRegistrationForExistingAdmins } from "./auth.service.js";

function hashRegistrationCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export async function initializeAdminManagement(): Promise<void> {
  await Admin.createIndexes();
  const indexes = await Admin.collection.indexes();
  const legacyRoleIndex = indexes.find(
    (index) => index.unique && index.key.role === 1,
  );
  if (legacyRoleIndex?.name) {
    await Admin.collection.dropIndex(legacyRoleIndex.name);
    console.log("Removed the legacy single-owner admin index.");
  }
  await RegistrationState.createIndexes();
  await closeRegistrationForExistingAdmins();
}

export async function listAdmins() {
  const admins = await Admin.find({})
    .select("email role createdAt")
    .sort({ createdAt: 1 })
    .lean();
  return admins.map((admin) => ({
    id: String(admin._id),
    email: admin.email,
    role: admin.role ?? "admin",
    createdAt: admin.createdAt,
  }));
}

export async function createAdminAccount(email: string, password: string) {
  const passwordHash = await bcrypt.hash(password, 12);
  const session = await mongoose.startSession();
  try {
    const admin = await session.withTransaction(async () => {
      const newAdmin = new Admin({
        email: email.toLowerCase(),
        passwordHash,
        role: "admin",
        tokenVersion: 0,
      });
      await newAdmin.save({ session });

      const state = await RegistrationState.findOne({ key: "admin-registration" }).session(session);
      if (state) {
        if (!state.registrationCompletedAt) {
          state.tokenHash = undefined;
          state.tokenExpiresAt = undefined;
          state.registrationCompletedAt = new Date();
          await state.save({ session });
        }
      } else {
        const newState = new RegistrationState({
          key: "admin-registration",
          registrationCompletedAt: new Date(),
        });
        await newState.save({ session });
      }
      return newAdmin;
    });
    if (!admin) throw new Error("Admin creation transaction did not return a result.");
    return { id: admin.id, email: admin.email, role: admin.role };
  } finally {
    await session.endSession();
  }
}

export async function deleteAdminAccount(adminId: string): Promise<void> {
  const deleted = await Admin.findByIdAndDelete(adminId);
  if (!deleted) throw new HttpError(404, "Admin account not found.", "ADMIN_NOT_FOUND");
}

export async function issueInitialRegistrationCode(): Promise<string> {
  const code = randomBytes(32).toString("base64url");
  const session = await mongoose.startSession();
  try {
    const issuedCode = await session.withTransaction(async () => {
      if (await Admin.exists({}).session(session)) {
        throw new HttpError(
          409,
          "An admin already exists; public registration is permanently closed.",
          "REGISTRATION_CLOSED",
        );
      }

      const state = await RegistrationState.findOne({ key: "admin-registration" }).session(session);
      if (state?.registrationCompletedAt) {
        throw new HttpError(
          409,
          "Public registration is permanently closed. Create accounts with this CLI.",
          "REGISTRATION_CLOSED",
        );
      }
      if (state) {
        state.tokenHash = hashRegistrationCode(code);
        state.tokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
        await state.save({ session });
      } else {
        const newState = new RegistrationState({
          key: "admin-registration",
          tokenHash: hashRegistrationCode(code),
          tokenExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
        });
        await newState.save({ session });
      }
      return code;
    });
    if (!issuedCode) throw new Error("Registration code transaction did not return a result.");
    return issuedCode;
  } finally {
    await session.endSession();
  }
}

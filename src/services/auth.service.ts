import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { requireJwtSecret } from "../config/env.js";
import { Admin } from "../models/Admin.js";
import { RegistrationState } from "../models/RegistrationState.js";
import { HttpError } from "../utils/HttpError.js";

const dummyPasswordHash = bcrypt.hash(randomBytes(32).toString("hex"), 12);

function createAccessToken(adminId: string, tokenVersion: number): string {
  return jwt.sign({ ver: tokenVersion }, requireJwtSecret(), {
    subject: adminId,
    expiresIn: "8h",
  });
}

function hashRegistrationCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export async function getRegistrationStatus() {
  const now = new Date();
  const [state, adminExists] = await Promise.all([
    RegistrationState.findOne({ key: "admin-registration" }).lean(),
    Admin.exists({}),
  ]);
  return {
    registrationAvailable:
      !adminExists &&
      Boolean(state?.tokenHash) &&
      Boolean(state?.tokenExpiresAt && state.tokenExpiresAt > now) &&
      !state?.registrationCompletedAt,
  };
}

export async function registerFirstAdmin(
  email: string,
  password: string,
  registrationCode: string,
) {
  const passwordHash = await bcrypt.hash(password, 12);
  const session = await mongoose.startSession();
  try {
    const admin = await session.withTransaction(async () => {
      const state = await RegistrationState.findOne({
        key: "admin-registration",
        tokenHash: hashRegistrationCode(registrationCode),
        tokenExpiresAt: { $gt: new Date() },
        registrationCompletedAt: { $exists: false },
      }).session(session);
      if (!state) {
        throw new HttpError(
          403,
          "Registration is closed or the one-time registration code is invalid.",
          "REGISTRATION_CLOSED",
        );
      }
      if (await Admin.exists({}).session(session)) {
        throw new HttpError(409, "An admin account already exists.", "ADMIN_ALREADY_REGISTERED");
      }

      const newAdmin = new Admin({
        email: email.toLowerCase(),
        passwordHash,
        role: "admin",
        tokenVersion: 0,
      });
      await newAdmin.save({ session });
      state.tokenHash = undefined;
      state.tokenExpiresAt = undefined;
      state.registrationCompletedAt = new Date();
      await state.save({ session });
      return newAdmin;
    });
    if (!admin) throw new Error("Admin registration transaction did not return a result.");
    return {
      accessToken: createAccessToken(admin.id, admin.tokenVersion),
      tokenType: "Bearer",
      expiresInSeconds: 8 * 60 * 60,
      admin: { id: admin.id, email: admin.email, role: admin.role ?? "admin" },
    };
  } finally {
    await session.endSession();
  }
}

export async function closeRegistrationForExistingAdmins(): Promise<void> {
  if (!(await Admin.exists({}))) return;
  const state = await RegistrationState.findOne({ key: "admin-registration" });
  if (state?.registrationCompletedAt) return;
  if (state) {
    state.tokenHash = undefined;
    state.tokenExpiresAt = undefined;
    state.registrationCompletedAt = new Date();
    await state.save();
    return;
  }
  await RegistrationState.create({
    key: "admin-registration",
    registrationCompletedAt: new Date(),
  });
}

export async function signIn(email: string, password: string) {
  const admin = await Admin.findOne({ email: email.toLowerCase() });
  const hash = admin?.passwordHash ?? (await dummyPasswordHash);
  const passwordMatches = await bcrypt.compare(password, hash);
  if (!admin || !passwordMatches) {
    throw new HttpError(401, "Email or password is incorrect.", "INVALID_CREDENTIALS");
  }
  return {
    accessToken: createAccessToken(admin.id, admin.tokenVersion),
    tokenType: "Bearer",
    expiresInSeconds: 8 * 60 * 60,
    admin: { id: admin.id, email: admin.email, role: admin.role ?? "admin" },
  };
}

export async function changeAdminCredentials(
  adminId: string,
  currentPassword: string,
  newPassword: string,
  email?: string,
) {
  const admin = await Admin.findById(adminId);
  if (!admin || !(await bcrypt.compare(currentPassword, admin.passwordHash))) {
    throw new HttpError(401, "Current password is incorrect.", "INVALID_CREDENTIALS");
  }
  admin.passwordHash = await bcrypt.hash(newPassword, 12);
  if (email) admin.email = email.toLowerCase();
  admin.tokenVersion += 1;
  await admin.save();
  return {
    accessToken: createAccessToken(admin.id, admin.tokenVersion),
    tokenType: "Bearer",
    expiresInSeconds: 8 * 60 * 60,
    admin: { id: admin.id, email: admin.email, role: admin.role ?? "admin" },
  };
}

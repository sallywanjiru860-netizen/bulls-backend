import { Router } from "express";
import { Admin } from "../models/Admin.js";
import {
  changeCredentialsSchema,
  loginSchema,
  registrationSchema,
} from "../schemas/auth.schema.js";
import {
  changeAdminCredentials,
  getRegistrationStatus,
  registerFirstAdmin,
  signIn,
} from "../services/auth.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { requireAdmin } from "../middleware/adminAuth.js";
import { loginRateLimit } from "../middleware/rateLimits.js";
import { HttpError } from "../utils/HttpError.js";

export const authRouter = Router();

authRouter.get(
  "/registration-status",
  asyncHandler(async (_request, response) => {
    response.json(await getRegistrationStatus());
  }),
);

authRouter.post(
  "/register",
  loginRateLimit,
  asyncHandler(async (request, response) => {
    const input = registrationSchema.parse(request.body);
    response.status(201).json(
      await registerFirstAdmin(input.email, input.password, input.registrationCode),
    );
  }),
);

authRouter.post(
  "/login",
  loginRateLimit,
  asyncHandler(async (request, response) => {
    const input = loginSchema.parse(request.body);
    response.json(await signIn(input.email, input.password));
  }),
);

authRouter.get(
  "/me",
  requireAdmin,
  asyncHandler(async (request, response) => {
    const admin = await Admin.findById(request.adminId).select("email role");
    if (!admin) {
      response.status(401).json({ error: { code: "SESSION_EXPIRED", message: "Sign in again." } });
      return;
    }
    response.json({ admin: { id: admin.id, email: admin.email, role: admin.role } });
  }),
);

authRouter.post(
  "/credentials",
  requireAdmin,
  asyncHandler(async (request, response) => {
    const input = changeCredentialsSchema.parse(request.body);
    if (!request.adminId) {
      throw new HttpError(401, "Admin authentication is required.", "AUTH_REQUIRED");
    }
    response.json(
      await changeAdminCredentials(
        request.adminId,
        input.currentPassword,
        input.newPassword,
        input.email,
      ),
    );
  }),
);

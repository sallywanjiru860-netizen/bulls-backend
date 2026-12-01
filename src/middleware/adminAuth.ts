import type { RequestHandler } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { Admin } from "../models/Admin.js";
import { requireJwtSecret } from "../config/env.js";
import { HttpError } from "../utils/HttpError.js";

type AdminToken = JwtPayload & { ver: number };

function isAdminToken(payload: string | JwtPayload): payload is AdminToken & { sub: string } {
  return (
    typeof payload !== "string" &&
    typeof payload.sub === "string" &&
    typeof payload.ver === "number"
  );
}

export const requireAdmin: RequestHandler = async (request, _response, next) => {
  const authorization = request.header("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    next(new HttpError(401, "Admin authentication is required.", "AUTH_REQUIRED"));
    return;
  }

  let decoded: string | JwtPayload;
  try {
    decoded = jwt.verify(authorization.slice(7), requireJwtSecret());
  } catch {
    next(new HttpError(401, "Invalid or expired authentication token.", "INVALID_TOKEN"));
    return;
  }

  if (!isAdminToken(decoded)) {
    next(new HttpError(401, "Invalid authentication token.", "INVALID_TOKEN"));
    return;
  }
  const admin = await Admin.findById(decoded.sub).select("_id tokenVersion");
  if (!admin || admin.tokenVersion !== decoded.ver) {
    next(new HttpError(401, "Your session has expired. Sign in again.", "SESSION_EXPIRED"));
    return;
  }
  request.adminId = admin.id;
  next();
};

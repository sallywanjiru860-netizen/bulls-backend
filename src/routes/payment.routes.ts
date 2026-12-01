import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { receiveMpesaCallback } from "../services/mpesa.service.js";
import { HttpError } from "../utils/HttpError.js";

export const paymentRouter = Router();

paymentRouter.post(
  "/mpesa/callback",
  asyncHandler(async (request, response) => {
    const token = request.query.token;
    const expected = env.MPESA_CALLBACK_TOKEN;
    if (
      typeof token !== "string" ||
      !expected ||
      Buffer.byteLength(token) !== Buffer.byteLength(expected) ||
      !timingSafeEqual(Buffer.from(token), Buffer.from(expected))
    ) {
      throw new HttpError(401, "Invalid payment callback authorization.", "INVALID_CALLBACK_TOKEN");
    }
    await receiveMpesaCallback(request.body);
    response.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }),
);

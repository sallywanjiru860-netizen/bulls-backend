import { z } from "zod";
import { env } from "../config/env.js";
import { Order } from "../models/Order.js";
import { HttpError } from "../utils/HttpError.js";
import { normalizeKenyanPhone } from "../utils/phone.js";
import { getCustomerOrder } from "./order.service.js";
import { applyMpesaCallback } from "./payment-order.service.js";
import { isMpesaConfigured } from "./mpesa-config.service.js";

const providerTokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.coerce.number().positive(),
});

const stkResponseSchema = z.object({
  ResponseCode: z.string(),
  CustomerMessage: z.string().optional(),
  CheckoutRequestID: z.string().optional(),
  MerchantRequestID: z.string().optional(),
});

const callbackSchema = z.object({
  Body: z.object({
    stkCallback: z.object({
      MerchantRequestID: z.string(),
      CheckoutRequestID: z.string(),
      ResultCode: z.number(),
      ResultDesc: z.string().optional(),
      CallbackMetadata: z.object({
        Item: z.array(z.object({ Name: z.string(), Value: z.unknown() })),
      }).optional(),
    }),
  }),
});

type MpesaCallback = z.infer<typeof callbackSchema>;
let cachedToken: { value: string; expiresAt: number } | undefined;

function providerBaseUrl(): string {
  return env.MPESA_ENVIRONMENT === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
}

function assertMpesaConfigured(): void {
  if (isMpesaConfigured()) return;
  const missing = [
    ["MPESA_CONSUMER_KEY", env.MPESA_CONSUMER_KEY],
    ["MPESA_CONSUMER_SECRET", env.MPESA_CONSUMER_SECRET],
    ["MPESA_SHORTCODE", env.MPESA_SHORTCODE],
    ["MPESA_PASSKEY", env.MPESA_PASSKEY],
    ["MPESA_CALLBACK_URL", env.MPESA_CALLBACK_URL],
    ["MPESA_CALLBACK_TOKEN", env.MPESA_CALLBACK_TOKEN],
  ].filter(([, value]) => !value).map(([name]) => name);
  if (missing.length > 0) {
    throw new HttpError(
      503,
      "M-Pesa payments are not configured. Contact the store to complete your order.",
      "MPESA_NOT_CONFIGURED",
    );
  }
}

async function getProviderToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 30_000) return cachedToken.value;
  assertMpesaConfigured();

  const credentials = Buffer.from(
    `${env.MPESA_CONSUMER_KEY}:${env.MPESA_CONSUMER_SECRET}`,
  ).toString("base64");
  const response = await callProvider(
    `${providerBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: { Authorization: `Basic ${credentials}` },
      signal: AbortSignal.timeout(10_000),
    },
    "Could not connect to M-Pesa. Please try again later.",
  );
  if (!response.ok) {
    throw new HttpError(
      502,
      "Could not connect to M-Pesa. Please try again later.",
      "PAYMENT_PROVIDER_UNAVAILABLE",
    );
  }
  const parsed = providerTokenSchema.safeParse(await readProviderJson(response));
  if (!parsed.success) {
    throw new HttpError(
      502,
      "M-Pesa returned an unexpected response. Please try again later.",
      "PAYMENT_PROVIDER_ERROR",
    );
  }
  cachedToken = {
    value: parsed.data.access_token,
    expiresAt: now + parsed.data.expires_in * 1000,
  };
  return cachedToken.value;
}

function mpesaTimestamp(date = new Date()): string {
  const kenyaTime = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  return kenyaTime.toISOString().replace(/\D/g, "").slice(0, 14);
}

export async function startMpesaPayment(
  orderNumber: string,
  accessToken: string | undefined,
  rawPhone: string,
) {
  if (!accessToken) {
    throw new HttpError(401, "Order access token is required.", "ORDER_ACCESS_REQUIRED");
  }
  assertMpesaConfigured();

  await getCustomerOrder(orderNumber, accessToken);
  const order = await Order.findOne({ orderNumber }).select("+accessTokenHash");
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  if (order.paymentMethod !== "mpesa") {
    throw new HttpError(409, "This order is not set up for M-Pesa.", "WRONG_PAYMENT_METHOD");
  }
  if (order.paymentStatus === "paid") {
    throw new HttpError(409, "This order has already been paid.", "ALREADY_PAID");
  }
  if (order.mpesaRequestAt) {
    throw new HttpError(
      409,
      "An M-Pesa prompt has already been requested for this order.",
      "PAYMENT_ALREADY_REQUESTED",
    );
  }
  if (order.status !== "pending_payment" || !order.expiresAt || order.expiresAt <= new Date()) {
    throw new HttpError(409, "This order is no longer awaiting payment.", "ORDER_NOT_PAYABLE");
  }
  const phone = normalizeKenyanPhone(rawPhone);
  const token = await getProviderToken();
  const now = new Date();
  const claimedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      status: "pending_payment",
      paymentStatus: "pending",
      expiresAt: { $gt: now },
      $or: [
        { mpesaRequestAt: { $exists: false } },
      ],
    },
    { $set: { mpesaRequestAt: now, mpesaPhone: phone } },
    { new: true },
  );
  if (!claimedOrder) {
    throw new HttpError(
      409,
      "An M-Pesa prompt has already been requested or this order is no longer payable.",
      "PAYMENT_ALREADY_REQUESTED",
    );
  }

  const timestamp = mpesaTimestamp();
  const password = Buffer.from(
    `${env.MPESA_SHORTCODE}${env.MPESA_PASSKEY}${timestamp}`,
  ).toString("base64");
  const response = await callProvider(`${providerBaseUrl()}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: env.MPESA_SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: env.MPESA_TRANSACTION_TYPE,
      Amount: claimedOrder.totalKes,
      PartyA: phone,
      PartyB: env.MPESA_SHORTCODE,
      PhoneNumber: phone,
      CallBackURL: env.MPESA_CALLBACK_URL,
      AccountReference: env.MPESA_ACCOUNT_REFERENCE.slice(0, 12),
      TransactionDesc: `Order ${claimedOrder.orderNumber}`.slice(0, 20),
    }),
    signal: AbortSignal.timeout(15_000),
  }, "Could not send an M-Pesa prompt. Please try again later.");
  if (!response.ok) {
    throw new HttpError(
      502,
      "Could not send an M-Pesa prompt. Please try again later.",
      "PAYMENT_PROVIDER_UNAVAILABLE",
    );
  }
  const parsed = stkResponseSchema.safeParse(await readProviderJson(response));
  if (
    !parsed.success ||
    parsed.data.ResponseCode !== "0" ||
    !parsed.data.CheckoutRequestID ||
    !parsed.data.MerchantRequestID
  ) {
    throw new HttpError(
      502,
      "M-Pesa could not start this payment. Please try again.",
      "PAYMENT_PROVIDER_ERROR",
    );
  }

  claimedOrder.mpesaCheckoutRequestId = parsed.data.CheckoutRequestID;
  claimedOrder.mpesaMerchantRequestId = parsed.data.MerchantRequestID;
  await claimedOrder.save();
  return {
    orderNumber: claimedOrder.orderNumber,
    checkoutRequestId: claimedOrder.mpesaCheckoutRequestId,
    message: "Check your phone and enter your M-Pesa PIN to pay.",
  };
}

export async function receiveMpesaCallback(rawBody: unknown): Promise<void> {
  const parsed = callbackSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new HttpError(400, "Invalid M-Pesa callback payload.", "INVALID_CALLBACK");
  }
  await applyMpesaCallback(parsed.data);
}

export { MpesaCallback };

async function callProvider(
  url: string,
  init: RequestInit,
  failureMessage: string,
): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new HttpError(502, failureMessage, "PAYMENT_PROVIDER_UNAVAILABLE");
  }
}

async function readProviderJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new HttpError(
      502,
      "M-Pesa returned an unexpected response. Please try again later.",
      "PAYMENT_PROVIDER_ERROR",
    );
  }
}

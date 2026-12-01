import mongoose from "mongoose";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { HttpError } from "../utils/HttpError.js";
import type { MpesaCallback } from "./mpesa.service.js";

function metadataValue(
  items: Array<{ Name: string; Value: unknown }> | undefined,
  name: string,
): unknown {
  return items?.find((item) => item.Name === name)?.Value;
}

async function releaseInventory(
  order: InstanceType<typeof Order>,
  session: mongoose.ClientSession,
): Promise<void> {
  if (order.inventoryReleasedAt) return;
  for (const item of order.items) {
    await Product.updateOne(
      { _id: item.productId },
      { $inc: { stockQuantity: item.quantity } },
      { session },
    );
  }
  order.inventoryReleasedAt = new Date();
}

export async function applyMpesaCallback(callback: MpesaCallback): Promise<void> {
  const stk = callback.Body.stkCallback;
  const receiptValue = metadataValue(stk.CallbackMetadata?.Item, "MpesaReceiptNumber");
  const amountValue = metadataValue(stk.CallbackMetadata?.Item, "Amount");
  const receipt = typeof receiptValue === "string" ? receiptValue : "";
  const amount = typeof amountValue === "number" ? amountValue : undefined;
  const session = await mongoose.startSession();
  try {
    const matched = await session.withTransaction(async () => {
      const order = await Order.findOne({
        mpesaCheckoutRequestId: stk.CheckoutRequestID,
        mpesaMerchantRequestId: stk.MerchantRequestID,
      }).session(session);
      if (!order) return false;
      if (order.paymentStatus === "paid" || order.paymentStatus === "refunded") return true;

      order.mpesaResultCode = stk.ResultCode;
      if (receipt) order.mpesaReceipt = receipt;
      if (amount !== undefined) order.mpesaAmountKes = amount;

      if (stk.ResultCode === 0) {
        if (amount === undefined || amount !== order.totalKes) {
          await order.save({ session });
          return true;
        }
        order.paymentStatus = "paid";
        if (order.status === "pending_payment" && order.expiresAt && order.expiresAt > new Date()) {
          order.status = "confirmed";
        } else if (order.status === "pending_payment") {
          await releaseInventory(order, session);
          order.status = "expired";
        }
      } else if (order.status === "pending_payment") {
        await releaseInventory(order, session);
        order.status = "expired";
        order.paymentStatus = "failed";
      } else if (order.paymentStatus === "pending") {
        order.paymentStatus = "failed";
      }

      await order.save({ session });
      return true;
    });
    if (!matched) {
      throw new HttpError(404, "M-Pesa payment reference was not found.", "PAYMENT_NOT_FOUND");
    }
  } finally {
    await session.endSession();
  }
}

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { StoreSettings } from "../models/StoreSettings.js";
import { HttpError } from "../utils/HttpError.js";
import { normalizeKenyanPhone } from "../utils/phone.js";
import { calculateOrderAmounts } from "../utils/pricing.js";
import { isMpesaConfigured } from "./mpesa-config.service.js";

const ORDER_PAYMENT_WINDOW_MS = 15 * 60 * 1000;

function hashAccessToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function orderTrackingView(order: {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  fulfillment?: { method: string } | null;
  items: Array<{ name: string; image?: string; unitPriceKes: number; quantity: number }>;
  subtotalKes: number;
  deliveryFeeKes: number;
  totalKes: number;
  expiresAt?: Date | null;
  createdAt: Date;
  mpesaReceipt?: string | null;
}) {
  if (!order.fulfillment) {
    throw new Error(`Order ${order.orderNumber} is missing fulfillment information.`);
  }
  return {
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    fulfillmentMethod: order.fulfillment.method,
    items: order.items.map((item) => ({
      name: item.name,
      image: item.image,
      unitPriceKes: item.unitPriceKes,
      quantity: item.quantity,
    })),
    subtotalKes: order.subtotalKes,
    deliveryFeeKes: order.deliveryFeeKes,
    totalKes: order.totalKes,
    expiresAt: order.expiresAt ?? undefined,
    createdAt: order.createdAt,
    mpesaReceipt: order.mpesaReceipt || undefined,
  };
}

function aggregateItems(items: Array<{ productId: string; quantity: number }>) {
  const quantities = new Map<string, number>();
  for (const item of items) {
    const productId = item.productId.toLowerCase();
    const quantity = (quantities.get(productId) ?? 0) + item.quantity;
    if (quantity > 99) {
      throw new HttpError(400, "A product quantity cannot exceed 99.", "INVALID_QUANTITY");
    }
    quantities.set(productId, quantity);
  }
  return [...quantities.entries()].map(([productId, quantity]) => ({ productId, quantity }));
}

async function restoreInventory(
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

export async function createCustomerOrder(input: {
  customer: { name: string; email?: string; phone: string };
  fulfillment: { method: "delivery" | "pickup"; address?: string; notes?: string };
  items: Array<{ productId: string; quantity: number }>;
  paymentMethod: "mpesa" | "pay_on_delivery";
  customerMessage?: string;
}) {
  const customerPhone = normalizeKenyanPhone(input.customer.phone);
  if (input.paymentMethod === "mpesa" && !isMpesaConfigured()) {
    throw new HttpError(
      503,
      "M-Pesa payments are not configured. Choose pay on delivery or WhatsApp ordering.",
      "MPESA_NOT_CONFIGURED",
    );
  }
  const requestedItems = aggregateItems(input.items);
  const settings = await StoreSettings.findOne({ key: "store" }).lean();
  if (!settings) {
    throw new HttpError(503, "Store settings are not configured.", "STORE_NOT_CONFIGURED");
  }
  if (input.fulfillment.method === "pickup" && !settings.pickupEnabled) {
    throw new HttpError(400, "Store pickup is currently unavailable.", "PICKUP_UNAVAILABLE");
  }

  const session = await mongoose.startSession();
  try {
    const outcome = await session.withTransaction(async () => {
      const products = await Product.find({
        _id: { $in: requestedItems.map((item) => item.productId) },
        status: "active",
      }).session(session);
      if (products.length !== requestedItems.length) {
        throw new HttpError(
          409,
          "One or more products are no longer available.",
          "PRODUCT_UNAVAILABLE",
        );
      }
      const productById = new Map(products.map((product) => [product.id, product]));
      const snapshot = requestedItems.map((requested) => {
        const product = productById.get(requested.productId);
        if (!product) {
          throw new HttpError(409, "A product is no longer available.", "PRODUCT_UNAVAILABLE");
        }
        return {
          product,
          quantity: requested.quantity,
          item: {
            productId: product._id,
            name: product.name,
            slug: product.slug,
            image: product.images[0] ?? "",
            unitPriceKes: product.priceKes,
            quantity: requested.quantity,
          },
        };
      });

      const subtotalKes = snapshot.reduce(
        (total, entry) => total + entry.product.priceKes * entry.quantity,
        0,
      );
      const amounts = calculateOrderAmounts({
        subtotalKes,
        fulfillmentMethod: input.fulfillment.method,
        deliveryFeeKes: settings.deliveryFeeKes,
        freeDeliveryFromKes: settings.freeDeliveryFromKes,
      });
      for (const entry of snapshot) {
        const result = await Product.updateOne(
          {
            _id: entry.product._id,
            status: "active",
            stockQuantity: { $gte: entry.quantity },
          },
          { $inc: { stockQuantity: -entry.quantity } },
          { session },
        );
        if (result.modifiedCount !== 1) {
          throw new HttpError(
            409,
            `${entry.product.name} does not have enough stock.`,
            "INSUFFICIENT_STOCK",
          );
        }
      }

      const accessToken = randomBytes(32).toString("base64url");
      const orderNumber = `BTQ-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
      const now = new Date();
      const order = new Order({
        orderNumber,
        accessTokenHash: hashAccessToken(accessToken),
        customer: {
          name: input.customer.name,
          email: input.customer.email ?? "",
          phone: customerPhone,
        },
        fulfillment: {
          method: input.fulfillment.method,
          address: input.fulfillment.address ?? "",
          notes: input.fulfillment.notes ?? "",
        },
        items: snapshot.map((entry) => entry.item),
        subtotalKes: amounts.subtotalKes,
        deliveryFeeKes: amounts.deliveryFeeKes,
        totalKes: amounts.totalKes,
        paymentMethod: input.paymentMethod,
        paymentStatus: "pending",
        status: input.paymentMethod === "mpesa" ? "pending_payment" : "confirmed",
        expiresAt:
          input.paymentMethod === "mpesa"
            ? new Date(now.getTime() + ORDER_PAYMENT_WINDOW_MS)
            : undefined,
        customerMessage: input.customerMessage ?? "",
      });
      await order.save({ session });
      return { order, accessToken };
    });
    if (!outcome) throw new Error("Order creation transaction did not return a result.");
    return {
      order: orderTrackingView(outcome.order),
      orderAccessToken: outcome.accessToken,
    };
  } finally {
    await session.endSession();
  }
}

export async function getCustomerOrder(orderNumber: string, accessToken: string | undefined) {
  if (!accessToken) {
    throw new HttpError(401, "Order access token is required.", "ORDER_ACCESS_REQUIRED");
  }
  const order = await Order.findOne({ orderNumber }).select("+accessTokenHash");
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  const expected = order.accessTokenHash;
  const actual = Buffer.from(hashAccessToken(accessToken), "hex");
  const stored = Buffer.from(expected, "hex");
  if (stored.length !== actual.length || !timingSafeEqual(stored, actual)) {
    throw new HttpError(403, "Order access token is invalid.", "INVALID_ORDER_ACCESS");
  }
  return orderTrackingView(order);
}

export async function getAdminOrder(orderId: string) {
  const order = await Order.findById(orderId).lean();
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  return order;
}

export async function listAdminOrders(query: {
  page: number;
  limit: number;
  status?: string;
}) {
  const filter = query.status ? { status: query.status } : {};
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    Order.countDocuments(filter),
  ]);
  return {
    items: orders,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}

type OrderStatus =
  | "pending_payment"
  | "confirmed"
  | "processing"
  | "ready_for_pickup"
  | "shipped"
  | "completed"
  | "cancelled"
  | "expired";

const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["ready_for_pickup", "shipped", "cancelled"],
  ready_for_pickup: ["completed", "cancelled"],
  shipped: ["completed"],
  completed: [],
  cancelled: [],
  expired: [],
};

export async function updateAdminOrder(
  orderId: string,
  updates: {
    status?: Exclude<OrderStatus, "pending_payment" | "expired">;
    paymentStatus?: "paid" | "refunded";
  },
) {
  const session = await mongoose.startSession();
  try {
    const updatedOrder = await session.withTransaction(async () => {
      const order = await Order.findById(orderId).session(session);
      if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");

      if (updates.status && updates.status !== order.status) {
        if (!allowedTransitions[order.status]?.includes(updates.status)) {
          throw new HttpError(
            409,
            `Order cannot move from ${order.status} to ${updates.status}.`,
            "INVALID_ORDER_TRANSITION",
          );
        }
        if (
          updates.status === "confirmed" &&
          order.paymentMethod === "mpesa" &&
          order.paymentStatus !== "paid" &&
          updates.paymentStatus !== "paid"
        ) {
          throw new HttpError(
            409,
            "An M-Pesa order cannot be confirmed until payment is received.",
            "PAYMENT_REQUIRED",
          );
        }
        if (updates.status === "ready_for_pickup" && order.fulfillment?.method !== "pickup") {
          throw new HttpError(
            409,
            "Only pickup orders can be marked ready for pickup.",
            "INVALID_FULFILLMENT_STATUS",
          );
        }
        if (updates.status === "shipped" && order.fulfillment?.method !== "delivery") {
          throw new HttpError(
            409,
            "Only delivery orders can be marked shipped.",
            "INVALID_FULFILLMENT_STATUS",
          );
        }
        if (updates.status === "cancelled") {
          await restoreInventory(order, session);
        }
        order.status = updates.status;
      }

      if (updates.paymentStatus === "paid") {
        if (order.paymentStatus !== "paid") order.paymentStatus = "paid";
      } else if (updates.paymentStatus === "refunded") {
        if (order.paymentStatus !== "paid") {
          throw new HttpError(409, "Only a paid order can be marked refunded.", "PAYMENT_NOT_PAID");
        }
        order.paymentStatus = "refunded";
      }

      await order.save({ session });
      return order.toObject();
    });
    if (!updatedOrder) throw new Error("Order update transaction did not return a result.");
    return updatedOrder;
  } finally {
    await session.endSession();
  }
}

export async function createWhatsAppOrder(input: {
  name?: string;
  items: Array<{ productId: string; quantity: number }>;
  message?: string;
}) {
  const settings = await StoreSettings.findOne({ key: "store" }).lean();
  if (!settings) {
    throw new HttpError(503, "Store contact settings are not configured.", "STORE_NOT_CONFIGURED");
  }
  const whatsapp = settings?.whatsapp.replace(/\D/g, "");
  if (!whatsapp || !/^254[17]\d{8}$/.test(whatsapp)) {
    throw new HttpError(
      503,
      "WhatsApp ordering is not available yet. Please contact the store directly.",
      "WHATSAPP_UNAVAILABLE",
    );
  }
  const requestedItems = aggregateItems(input.items);
  const products = await Product.find({
    _id: { $in: requestedItems.map((item) => item.productId) },
    status: "active",
  }).lean();
  if (products.length !== requestedItems.length) {
    throw new HttpError(409, "One or more products are no longer available.", "PRODUCT_UNAVAILABLE");
  }
  const productById = new Map(products.map((product) => [String(product._id), product]));
  const lines: string[] = [];
  let totalKes = 0;
  for (const item of requestedItems) {
    const product = productById.get(item.productId);
    if (!product || product.stockQuantity < item.quantity) {
      throw new HttpError(409, "A requested product is out of stock.", "INSUFFICIENT_STOCK");
    }
    totalKes += product.priceKes * item.quantity;
    lines.push(`- ${product.name} x${item.quantity} - KSh ${product.priceKes * item.quantity}`);
  }
  const message = [
    `Hello ${settings.name}, I would like to order:`,
    ...(input.name ? [`Customer: ${input.name}`] : []),
    ...lines,
    `Items total: KSh ${totalKes}`,
    ...(input.message ? [`Note: ${input.message}`] : []),
  ].join("\n");
  return { whatsappUrl: `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}` };
}

export async function expirePendingOrders(now = new Date()): Promise<number> {
  const expired = await Order.find({
    status: "pending_payment",
    expiresAt: { $lte: now },
  }).select("_id orderNumber");
  let count = 0;
  for (const candidate of expired) {
    const session = await mongoose.startSession();
    try {
      const didExpire = await session.withTransaction(async () => {
        const order = await Order.findOne({
          _id: candidate._id,
          status: "pending_payment",
          expiresAt: { $lte: now },
        }).session(session);
        if (!order) return false;
        await restoreInventory(order, session);
        order.status = "expired";
        order.paymentStatus = "failed";
        await order.save({ session });
        return true;
      });
      if (didExpire) count += 1;
    } catch (error) {
      console.error(`Could not expire order ${candidate.orderNumber}:`, error);
    } finally {
      await session.endSession();
    }
  }
  return count;
}

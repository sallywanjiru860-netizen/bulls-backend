import { z } from "zod";
import { siteContentSchema } from "./site-content.schema.js";

const orderItems = z
  .array(
    z.object({
      productId: z.string().regex(/^[a-f\d]{24}$/i),
      quantity: z.number().int().min(1).max(99),
    }),
  )
  .min(1)
  .max(20);

export const createOrderSchema = z
  .object({
    customer: z.object({
      name: z.string().trim().min(2).max(120),
      email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
      phone: z.string().trim().min(8).max(32),
    }),
    fulfillment: z.object({
      method: z.enum(["delivery", "pickup"]),
      address: z.string().trim().max(500).optional(),
      notes: z.string().trim().max(500).optional(),
    }),
    items: orderItems,
    paymentMethod: z.enum(["mpesa", "pay_on_delivery"]),
    customerMessage: z.string().trim().max(500).optional(),
  })
  .superRefine((order, context) => {
    if (order.fulfillment.method === "delivery" && !order.fulfillment.address?.trim()) {
      context.addIssue({
        code: "custom",
        path: ["fulfillment", "address"],
        message: "A delivery address is required.",
      });
    }
  });

export const whatsappOrderSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  items: orderItems,
  message: z.string().trim().max(500).optional(),
});

export const orderStatusSchema = z.object({
  status: z.enum([
    "confirmed",
    "processing",
    "ready_for_pickup",
    "shipped",
    "completed",
    "cancelled",
  ]).optional(),
  paymentStatus: z.enum(["paid", "refunded"]).optional(),
}).refine((value) => value.status !== undefined || value.paymentStatus !== undefined, {
  message: "Provide an order status or payment status.",
});

export const startMpesaSchema = z.object({
  phone: z.string().trim().min(8).max(32),
});

export const orderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum([
    "pending_payment",
    "confirmed",
    "processing",
    "ready_for_pickup",
    "shipped",
    "completed",
    "cancelled",
    "expired",
  ]).optional(),
});

export const storefrontUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  phone: z.string().trim().max(32).optional(),
  whatsapp: z.string().trim().max(32).optional(),
  address: z.string().trim().max(500).optional(),
  announcement: z.string().trim().max(300).optional(),
  deliveryFeeKes: z.number().int().min(0).max(1_000_000).optional(),
  freeDeliveryFromKes: z.number().int().min(0).max(10_000_000).nullable().optional(),
  pickupEnabled: z.boolean().optional(),
  siteContent: siteContentSchema.optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

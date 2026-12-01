import { Router } from "express";
import { z } from "zod";
import { Order } from "../models/Order.js";
import { requireAdmin } from "../middleware/adminAuth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { routeParam } from "../utils/routeParam.js";

const customerQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(24),
  search: z.string().trim().max(100).optional(),
});
const orderQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(10),
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const customerRouter = Router();
customerRouter.use(requireAdmin);

customerRouter.get(
  "/",
  asyncHandler(async (request, response) => {
    const query = customerQuerySchema.parse(request.query);
    const match = query.search
      ? {
          $or: [
            { "customer.name": { $regex: escapeRegex(query.search), $options: "i" } },
            { "customer.email": { $regex: escapeRegex(query.search), $options: "i" } },
            { "customer.phone": { $regex: escapeRegex(query.search), $options: "i" } },
          ],
        }
      : {};
    const [result] = await Order.aggregate([
      { $match: match },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$customer.phone",
          name: { $first: "$customer.name" },
          email: { $first: "$customer.email" },
          orderCount: { $sum: 1 },
          paidSalesKes: {
            $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$totalKes", 0] },
          },
          lastOrderAt: { $max: "$createdAt" },
          latestOrder: {
            $first: {
              orderNumber: "$orderNumber",
              status: "$status",
              paymentStatus: "$paymentStatus",
              totalKes: "$totalKes",
            },
          },
        },
      },
      { $sort: { lastOrderAt: -1 } },
      {
        $facet: {
          items: [
            { $skip: (query.page - 1) * query.limit },
            { $limit: query.limit },
            {
              $project: {
                _id: 0,
                phone: "$_id",
                name: 1,
                email: 1,
                orderCount: 1,
                paidSalesKes: 1,
                lastOrderAt: 1,
                latestOrder: 1,
              },
            },
          ],
          total: [{ $count: "count" }],
        },
      },
    ]);
    const total = result?.total[0]?.count ?? 0;
    response.json({
      items: result?.items ?? [],
      pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
    });
  }),
);

customerRouter.get(
  "/:phone/orders",
  asyncHandler(async (request, response) => {
    const query = orderQuerySchema.parse(request.query);
    const phone = routeParam(request.params.phone, "phone");
    const [items, total] = await Promise.all([
      Order.find({ "customer.phone": phone })
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean(),
      Order.countDocuments({ "customer.phone": phone }),
    ]);
    response.json({
      items,
      pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
    });
  }),
);

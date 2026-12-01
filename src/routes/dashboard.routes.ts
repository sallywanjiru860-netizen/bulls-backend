import { Router } from "express";
import { z } from "zod";
import { requireAdmin } from "../middleware/adminAuth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";

export const dashboardRouter = Router();
dashboardRouter.use(requireAdmin);
dashboardRouter.get(
  "/",
  asyncHandler(async (_request, response) => {
    const query = z.object({ range: z.enum(["7", "30", "90"]).default("7") }).parse(_request.query);
    const days = Number(query.range);
    const startDate = new Date();
    startDate.setUTCHours(0, 0, 0, 0);
    startDate.setUTCDate(startDate.getUTCDate() - days + 1);
    const [
      activeProducts,
      lowStockProducts,
      outOfStockProducts,
      pendingOrders,
      paidSales,
      salesTrend,
      orderStatuses,
      topProducts,
      customerCount,
    ] = await Promise.all([
      Product.countDocuments({ status: "active" }),
      Product.countDocuments({ status: "active", stockQuantity: { $gt: 0, $lte: 5 } }),
      Product.countDocuments({ status: "active", stockQuantity: 0 }),
      Order.countDocuments({ status: { $in: ["pending_payment", "confirmed", "processing"] } }),
      Order.aggregate([
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: null, totalKes: { $sum: "$totalKes" }, orderCount: { $sum: 1 } } },
      ]),
      Order.aggregate<{ _id: string; salesKes: number; orderCount: number }>([
        { $match: { paymentStatus: "paid", createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } },
            salesKes: { $sum: "$totalKes" },
            orderCount: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate<{ _id: string; count: number }>([
        { $group: { _id: "$status", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Order.aggregate<{ _id: string; name: string; units: number; salesKes: number }>([
        { $match: { paymentStatus: "paid" } },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.productId",
            name: { $first: "$items.name" },
            units: { $sum: "$items.quantity" },
            salesKes: { $sum: { $multiply: ["$items.unitPriceKes", "$items.quantity"] } },
          },
        },
        { $sort: { salesKes: -1 } },
        { $limit: 5 },
      ]),
      Order.aggregate<{ total: number }>([
        { $group: { _id: "$customer.phone" } },
        { $count: "total" },
      ]),
    ]);
    const salesByDate = new Map(salesTrend.map((day) => [day._id, day]));
    const trend = Array.from({ length: days }, (_, index) => {
      const date = new Date(startDate);
      date.setUTCDate(startDate.getUTCDate() + index);
      const key = date.toISOString().slice(0, 10);
      const day = salesByDate.get(key);
      return { date: key, salesKes: day?.salesKes ?? 0, orderCount: day?.orderCount ?? 0 };
    });
    response.json({
      summary: {
        activeProducts,
        lowStockProducts,
        outOfStockProducts,
        pendingOrders,
        paidSalesKes: paidSales[0]?.totalKes ?? 0,
        paidOrderCount: paidSales[0]?.orderCount ?? 0,
      },
      analytics: {
        rangeDays: days,
        customerCount: customerCount[0]?.total ?? 0,
        salesTrend: trend,
        orderStatuses,
        topProducts,
      },
    });
  }),
);

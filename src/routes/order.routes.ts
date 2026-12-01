import { Router } from "express";
import { requireAdmin } from "../middleware/adminAuth.js";
import { checkoutRateLimit } from "../middleware/rateLimits.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  createOrderSchema,
  orderListQuerySchema,
  orderStatusSchema,
  startMpesaSchema,
  whatsappOrderSchema,
} from "../schemas/order.schema.js";
import {
  createCustomerOrder,
  createWhatsAppOrder,
  getAdminOrder,
  getCustomerOrder,
  listAdminOrders,
  updateAdminOrder,
} from "../services/order.service.js";
import { startMpesaPayment } from "../services/mpesa.service.js";
import { routeParam } from "../utils/routeParam.js";

export const orderRouter = Router();

orderRouter.post(
  "/",
  checkoutRateLimit,
  asyncHandler(async (request, response) => {
    const result = await createCustomerOrder(createOrderSchema.parse(request.body));
    response.status(201).json(result);
  }),
);

orderRouter.get(
  "/:orderNumber",
  asyncHandler(async (request, response) => {
    response.json({
      order: await getCustomerOrder(
        routeParam(request.params.orderNumber, "order number"),
        request.header("x-order-access-token"),
      ),
    });
  }),
);

orderRouter.post(
  "/:orderNumber/payments/mpesa",
  checkoutRateLimit,
  asyncHandler(async (request, response) => {
    const input = startMpesaSchema.parse(request.body);
    response.json(
      await startMpesaPayment(
        routeParam(request.params.orderNumber, "order number"),
        request.header("x-order-access-token"),
        input.phone,
      ),
    );
  }),
);

orderRouter.post(
  "/whatsapp",
  checkoutRateLimit,
  asyncHandler(async (request, response) => {
    response.json(await createWhatsAppOrder(whatsappOrderSchema.parse(request.body)));
  }),
);

export const adminOrderRouter = Router();
adminOrderRouter.use(requireAdmin);

adminOrderRouter.get(
  "/",
  asyncHandler(async (request, response) => {
    response.json(await listAdminOrders(orderListQuerySchema.parse(request.query)));
  }),
);

adminOrderRouter.get(
  "/:id",
  asyncHandler(async (request, response) => {
    response.json({ order: await getAdminOrder(routeParam(request.params.id)) });
  }),
);

adminOrderRouter.patch(
  "/:id",
  asyncHandler(async (request, response) => {
    const order = await updateAdminOrder(
      routeParam(request.params.id),
      orderStatusSchema.parse(request.body),
    );
    response.json({
      order,
      refundRequired:
        ["cancelled", "expired"].includes(order.status) && order.paymentStatus === "paid",
    });
  }),
);

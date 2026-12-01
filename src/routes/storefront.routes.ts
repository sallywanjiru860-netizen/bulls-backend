import { Router } from "express";
import { requireAdmin } from "../middleware/adminAuth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { storefrontUpdateSchema } from "../schemas/order.schema.js";
import {
  getStorefrontSettings,
  updateStorefrontSettings,
} from "../services/storefront.service.js";
import { isMpesaConfigured } from "../services/mpesa-config.service.js";

export const storefrontRouter = Router();

storefrontRouter.get(
  "/",
  asyncHandler(async (_request, response) => {
    const settings = await getStorefrontSettings();
    const { siteContent, ...storefront } = settings;
    response.json({
      storefront,
      siteContent,
      paymentOptions: { mpesa: isMpesaConfigured(), payOnDelivery: true },
    });
  }),
);

export const adminStorefrontRouter = Router();
adminStorefrontRouter.use(requireAdmin);
adminStorefrontRouter.get(
  "/",
  asyncHandler(async (_request, response) => {
    response.json({ storefront: await getStorefrontSettings() });
  }),
);
adminStorefrontRouter.patch(
  "/",
  asyncHandler(async (request, response) => {
    const input = storefrontUpdateSchema.parse(request.body);
    response.json({ storefront: await updateStorefrontSettings(input) });
  }),
);

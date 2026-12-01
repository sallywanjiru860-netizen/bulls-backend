import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.routes.js";
import { dashboardRouter } from "./routes/dashboard.routes.js";
import { catalogRouter } from "./routes/catalog.routes.js";
import { customerRouter } from "./routes/customer.routes.js";
import { inventoryRouter } from "./routes/inventory.routes.js";
import { adminOrderRouter, orderRouter } from "./routes/order.routes.js";
import { paymentRouter } from "./routes/payment.routes.js";
import { mediaRouter } from "./routes/media.routes.js";
import { adminProductRouter, productRouter } from "./routes/product.routes.js";
import { adminStorefrontRouter, storefrontRouter } from "./routes/storefront.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || env.frontendOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  }),
);
app.use(express.json({ limit: "100kb" }));

app.get("/health", (_request, response) => {
  const ready = mongoose.connection.readyState === 1;
  response.status(ready ? 200 : 503).json({
    status: ready ? "ok" : "unavailable",
    service: "boutique-store-api",
    version: process.env.npm_package_version ?? "1.0.0",
    environment: env.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    database: {
      status: ready ? "connected" : "disconnected",
      readyState: mongoose.connection.readyState,
    },
  });
});

app.use("/api/admin/auth", authRouter);
app.use("/api/admin/dashboard", dashboardRouter);
app.use("/api/admin/products", adminProductRouter);
app.use("/api/admin/catalog", catalogRouter);
app.use("/api/admin/inventory", inventoryRouter);
app.use("/api/admin/customers", customerRouter);
app.use("/api/admin/orders", adminOrderRouter);
app.use("/api/admin/storefront", adminStorefrontRouter);
app.use("/api/media", mediaRouter);
app.use("/api/products", productRouter);
app.use("/api/orders", orderRouter);
app.use("/api/storefront", storefrontRouter);
app.use("/api/payments", paymentRouter);
app.use(notFoundHandler);
app.use(errorHandler);

export { app };

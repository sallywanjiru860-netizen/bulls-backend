import { app } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { ensureJwtSecret, env } from "./config/env.js";
import { initializeAdminManagement } from "./services/admin-management.service.js";
import { getStorefrontSettings } from "./services/storefront.service.js";
import { expirePendingOrders } from "./services/order.service.js";

async function startServer(): Promise<void> {
  await ensureJwtSecret();
  await connectDatabase();
  await initializeAdminManagement();
  await getStorefrontSettings();

  const server = app.listen(env.PORT, () => {
    console.log(`Boutique API listening on port ${env.PORT}`);
  });
  const expiryTimer = setInterval(() => {
    void expirePendingOrders().catch((error: unknown) => {
      console.error("Could not run pending order expiry:", error);
    });
  }, 60_000);
  expiryTimer.unref();

  const shutdown = async (signal: string) => {
    console.log(`${signal} received; shutting down.`);
    clearInterval(expiryTimer);
    server.close(async (error) => {
      if (error) {
        console.error("HTTP server shutdown failed:", error);
        process.exitCode = 1;
      }
      await disconnectDatabase();
      process.exit();
    });
  };
  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
}

void startServer().catch((error: unknown) => {
  console.error("Could not start the boutique API:", error);
  process.exitCode = 1;
});

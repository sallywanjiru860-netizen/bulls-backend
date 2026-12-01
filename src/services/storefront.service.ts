import { env } from "../config/env.js";
import { StoreSettings } from "../models/StoreSettings.js";
import { DEFAULT_SITE_CONTENT } from "../config/siteContent.js";

export async function getStorefrontSettings() {
  const settings = await StoreSettings.findOneAndUpdate(
    { key: "store" },
    {
      $setOnInsert: {
        name: env.STORE_NAME,
        description: env.STORE_DESCRIPTION,
        email: env.STORE_EMAIL ?? "",
        phone: env.STORE_PHONE,
        whatsapp: env.STORE_WHATSAPP,
        address: env.STORE_ADDRESS,
        announcement: env.STORE_ANNOUNCEMENT,
        siteContent: DEFAULT_SITE_CONTENT,
        deliveryFeeKes: env.STORE_DELIVERY_FEE_KES,
        freeDeliveryFromKes: env.STORE_FREE_DELIVERY_FROM_KES,
        pickupEnabled: env.STORE_PICKUP_ENABLED,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return {
    ...settings.toObject(),
    siteContent: settings.siteContent ?? DEFAULT_SITE_CONTENT,
  };
}

export async function updateStorefrontSettings(
  updates: Record<string, unknown>,
) {
  const fields = { ...updates };
  const unset: Record<string, 1> = {};
  if (fields.freeDeliveryFromKes === null) {
    delete fields.freeDeliveryFromKes;
    unset.freeDeliveryFromKes = 1;
  }
  const update: Record<string, unknown> = { $set: fields };
  if (Object.keys(unset).length > 0) update.$unset = unset;
  return StoreSettings.findOneAndUpdate({ key: "store" }, update, {
    new: true,
    runValidators: true,
    upsert: true,
    setDefaultsOnInsert: true,
  });
}

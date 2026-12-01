import { env } from "../config/env.js";

export function isMpesaConfigured(): boolean {
  return Boolean(
    env.MPESA_CONSUMER_KEY &&
      env.MPESA_CONSUMER_SECRET &&
      env.MPESA_SHORTCODE &&
      env.MPESA_PASSKEY &&
      env.MPESA_CALLBACK_URL &&
      env.MPESA_CALLBACK_TOKEN,
  );
}

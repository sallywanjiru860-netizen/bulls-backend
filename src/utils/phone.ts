import { HttpError } from "./HttpError.js";

export function normalizeKenyanPhone(input: string): string {
  const digits = input.replace(/[\s()+-]/g, "");
  const normalized = digits.startsWith("0")
    ? `254${digits.slice(1)}`
    : digits;
  if (!/^254[17]\d{8}$/.test(normalized)) {
    throw new HttpError(400, "Enter a valid Kenyan mobile number.", "INVALID_PHONE");
  }
  return normalized;
}

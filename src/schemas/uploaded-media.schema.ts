import { z } from "zod";

export const uploadedMediaUrlSchema = z
  .string()
  .regex(/^\/api\/media\/[a-f\d]{24}$/i, "Use a valid uploaded image URL.");

export const siteImageReferenceSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) =>
      value === "" ||
      uploadedMediaUrlSchema.safeParse(value).success ||
      (() => {
        try {
          return new URL(value).protocol === "https:";
        } catch {
          return false;
        }
      })(),
    "Use an HTTPS image URL or an uploaded site image.",
  );

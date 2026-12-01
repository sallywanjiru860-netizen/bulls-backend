import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export const registrationSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(6).max(128),
  registrationCode: z.string().min(32).max(128),
});

export const changeCredentialsSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  email: z.string().trim().email().max(254).optional(),
  newPassword: z.string().min(6).max(128),
});

import { z } from "zod";
import { customerStrongPasswordSchema } from "./storefront-auth.validator";

export const customerRegisterSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().optional(),
  email: z.string().email("Invalid email format"),
  phone: z.string().optional(),
  password: customerStrongPasswordSchema,
});

export const customerLoginSchema = z.object({
  email: z.string().email("Invalid email format"),
  password: z.string().min(6, "Password must be at least 6 characters long"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Invalid email format"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, "Token is required"),
  newPassword: customerStrongPasswordSchema,
});

export const verifyEmailSchema = z.object({
  token: z.string().min(1, "Token is required"),
});

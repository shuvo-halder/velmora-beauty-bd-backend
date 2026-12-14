import { z } from "zod";

export const adjustInventorySchema = z.object({
  quantity: z.coerce.number().int("Quantity must be a whole number").min(0, "Quantity cannot be negative"),
  reason: z.string().trim().min(3, "A reason is required").max(500, "Reason is too long"),
});

import { z } from "zod";

export const TICKET_STATUSES = [
  "pending_approval",
  "approved",
  "in_progress",
  "completed",
] as const;

export const listQuerySchema = z.object({
  status: z.enum([...TICKET_STATUSES, "all"]).default("pending_approval"),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  q: z.string().trim().max(200).optional(),
  cursor: z.string().trim().max(500).optional(),
  sort: z.enum(["created_at", "updated_at", "status"]).default("created_at"),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

export const loginSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s-]{6,19}$/, "Enter a valid phone number."),
  password: z.string().min(1, "Enter your password.").max(200),
});

export const decisionSchema = z.object({
  decision: z.enum(["approve", "reject", "return"]),
  comment: z.string().trim().max(2000).default(""),
});

export const attachmentIdSchema = z.string().uuid();

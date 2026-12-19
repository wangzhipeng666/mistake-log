import { z } from "zod";
import { subjects } from "./types.ts";

export const fields = z.object({
  title: z.string().trim().max(80),
  subject: z.enum(subjects),
  choice: z.string().max(4),
  answer: z.string().max(4),
  note: z.string().trim().max(5000),
  starred: z.boolean(),
  mastered: z.boolean(),
  reviews: z.number().int().nonnegative().safe(),
});
export const formSchema = z.object({
  id: z.string().uuid().optional(),
  revision: z.number().int().positive().safe().optional(),
  fields,
  photos: z.array(z.string().max(50)).min(1).max(6),
});
export const storedQuestion = fields.extend({
  id: z.string().uuid(),
  revision: z.number().int().positive().safe(),
  created: z.number().int().positive().max(8640000000000000),
  photos: z.array(z.string().uuid()).min(1).max(6),
}).strict();

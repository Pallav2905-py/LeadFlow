import { z } from "zod";
import { dateTime, enumOf, objectId, optionalObjectId, optionalText } from "@/lib/validation/common";
import { FOLLOW_UP_TYPES, PRIORITIES } from "@/constants";

export const followUpSchema = z.object({
  leadId: objectId.or(z.literal("")).refine((v) => v !== "", "Choose a lead"),
  assignedToId: optionalObjectId,
  dueAt: dateTime("Due date"),
  type: enumOf(FOLLOW_UP_TYPES),
  priority: enumOf(PRIORITIES),
  notes: optionalText(2000),
  callId: optionalObjectId,
});

export const followUpUpdateSchema = followUpSchema.omit({ leadId: true });

export const completeFollowUpSchema = z.object({
  completionNote: optionalText(1000),
});

export const followUpQuerySchema = z.object({
  tab: z.enum(["today", "upcoming", "overdue", "completed"]).default("today").catch("today"),
  rep: z.union([objectId, z.literal("me")]).optional().catch(undefined),
  type: enumOf(FOLLOW_UP_TYPES).optional().catch(undefined),
  priority: enumOf(PRIORITIES).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  view: z.enum(["list", "week"]).default("list").catch("list"),
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
});

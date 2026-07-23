import { z } from "zod";

const Level = z.enum(["low", "medium", "high", "critical"]);

/** Validated shape of a single enrichment result — the LLM must satisfy this. */
export const EnrichmentSchema = z.object({
  intent: z.string().min(1),
  sentiment: z.enum(["positive", "neutral", "negative"]),
  emotion: z.string().min(1),
  urgency: Level,
  topic: z.string().min(1),
  feature: z.string().optional(),
  journeyStage: z.string().optional(),
  segment: z.string().optional(),
  severity: Level,
  rootCause: z.string().optional(),
  competitorMention: z.string().optional(),
  productArea: z.string().optional(),
  category: z.string().min(1),
  businessImpact: z.string().optional(),
  revenueRisk: z.number().nonnegative().optional(),
  suggestedLabels: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  rationale: z.record(z.string()).default({}),
});

export type EnrichmentResult = z.infer<typeof EnrichmentSchema>;

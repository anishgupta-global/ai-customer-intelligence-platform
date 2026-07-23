import { z } from "zod";

/** Common schema every connector normalizes feedback into. */
export const NormalizedFeedbackSchema = z.object({
  externalId: z.string().min(1),
  source: z.string().min(1),
  channel: z.string().optional(),
  ts: z.string().datetime({ offset: true }).optional(),
  language: z.string().optional(),
  customer: z
    .object({
      id: z.string().optional(),
      name: z.string().optional(),
      email: z.string().optional(),
    })
    .optional(),
  company: z
    .object({
      id: z.string().optional(),
      name: z.string().optional(),
      plan: z.string().optional(),
      arr: z.number().optional(),
      size: z.string().optional(),
    })
    .optional(),
  plan: z.string().optional(),
  region: z.string().optional(),
  journeyStage: z.string().optional(),
  productVersion: z.string().optional(),
  message: z.string().min(1),
  attachments: z.array(z.unknown()).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export type NormalizedFeedback = z.infer<typeof NormalizedFeedbackSchema>;

export type Sentiment = "positive" | "neutral" | "negative";
export type Level = "low" | "medium" | "high" | "critical";

/** Everything the AI enrichment stage extracts from a single feedback item. */
export interface Enrichment {
  intent: string;
  sentiment: Sentiment;
  emotion: string;
  urgency: Level;
  topic: string;
  feature?: string;
  journeyStage?: string;
  segment?: string;
  severity: Level;
  rootCause?: string;
  competitorMention?: string;
  productArea?: string;
  category: string;
  businessImpact?: string;
  revenueRisk?: number;
  suggestedLabels: string[];
  confidence: number;
  /** Per-field one-line explanations — the explainability contract. */
  rationale: Record<string, string>;
}

/** Similarity threshold for assigning an item to an existing cluster (cosine). */
export const CLUSTER_SIM_THRESHOLD = 0.83;

/** Embedding dimensionality used across providers and the pgvector columns. */
export const EMBEDDING_DIM = 768;

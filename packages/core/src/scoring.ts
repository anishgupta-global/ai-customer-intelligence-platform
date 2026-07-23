import type { Level } from "./types";

export const LEVEL_SCORE: Record<Level, number> = {
  low: 0.25,
  medium: 0.5,
  high: 0.75,
  critical: 1,
};

/** Raw signals aggregated per opportunity (cluster). */
export interface OpportunitySignals {
  /** Number of feedback items in the cluster. */
  frequency: number;
  /** (items last 7d − items prior 7d) / max(prior, 1), clamped to [-1, 1]. */
  trendVelocity: number;
  /** Sum of estimated revenue at risk across items (currency units). */
  revenueAtRisk: number;
  /** Mean LEVEL_SCORE of item severities, 0..1. */
  severity: number;
  /** Mean LEVEL_SCORE of item urgencies, 0..1. */
  urgency: number;
  /** Mean enrichment confidence, 0..1. */
  confidence: number;
  /** Share of items with quantified business impact, 0..1. */
  businessImpact: number;
  /** Share of items from high-value segments (e.g. enterprise), 0..1. */
  segmentWeight: number;
}

export type ScoringWeights = Record<keyof OpportunitySignals, number>;

export const DEFAULT_WEIGHTS: ScoringWeights = {
  frequency: 0.2,
  trendVelocity: 0.15,
  revenueAtRisk: 0.25,
  severity: 0.15,
  urgency: 0.1,
  confidence: 0.05,
  businessImpact: 0.05,
  segmentWeight: 0.05,
};

export interface ScoreBreakdownEntry {
  raw: number;
  normalized: number;
  weight: number;
  /** Points this signal contributed to the 0–100 score. */
  contribution: number;
}

export interface OpportunityScore {
  /** 0–100. */
  score: number;
  breakdown: Record<keyof OpportunitySignals, ScoreBreakdownEntry>;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Log-scale normalization so a signal saturates at `cap` instead of dominating linearly. */
const logNorm = (v: number, cap: number) =>
  Math.min(1, Math.log10(1 + Math.max(0, v)) / Math.log10(1 + cap));

export function normalizeSignals(s: OpportunitySignals): Record<keyof OpportunitySignals, number> {
  return {
    frequency: logNorm(s.frequency, 500),
    trendVelocity: clamp01((Math.max(-1, Math.min(1, s.trendVelocity)) + 1) / 2),
    revenueAtRisk: logNorm(s.revenueAtRisk, 1_000_000),
    severity: clamp01(s.severity),
    urgency: clamp01(s.urgency),
    confidence: clamp01(s.confidence),
    businessImpact: clamp01(s.businessImpact),
    segmentWeight: clamp01(s.segmentWeight),
  };
}

/**
 * Weighted, explainable opportunity score. Weights are org-configurable and
 * re-normalized so any weight set maps to a 0–100 scale.
 */
export function scoreOpportunity(
  signals: OpportunitySignals,
  weights: ScoringWeights = DEFAULT_WEIGHTS,
): OpportunityScore {
  const normalized = normalizeSignals(signals);
  const keys = Object.keys(DEFAULT_WEIGHTS) as (keyof OpportunitySignals)[];
  const totalWeight = keys.reduce((acc, k) => acc + (weights[k] ?? 0), 0) || 1;

  let score = 0;
  const breakdown = {} as OpportunityScore["breakdown"];
  for (const k of keys) {
    const w = weights[k] ?? 0;
    const contribution = ((w * normalized[k]) / totalWeight) * 100;
    score += contribution;
    breakdown[k] = {
      raw: signals[k],
      normalized: Math.round(normalized[k] * 1000) / 1000,
      weight: w,
      contribution: Math.round(contribution * 10) / 10,
    };
  }
  return { score: Math.round(score * 10) / 10, breakdown };
}

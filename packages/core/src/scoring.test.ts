import { describe, expect, it } from "vitest";
import { DEFAULT_WEIGHTS, scoreOpportunity, type OpportunitySignals } from "./scoring";

const base: OpportunitySignals = {
  frequency: 10,
  trendVelocity: 0,
  revenueAtRisk: 10_000,
  severity: 0.5,
  urgency: 0.5,
  confidence: 0.8,
  businessImpact: 0.3,
  segmentWeight: 0.2,
};

describe("scoreOpportunity", () => {
  it("returns a score between 0 and 100 with a full breakdown", () => {
    const { score, breakdown } = scoreOpportunity(base);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(100);
    expect(Object.keys(breakdown)).toEqual(Object.keys(DEFAULT_WEIGHTS));
    const sum = Object.values(breakdown).reduce((acc, b) => acc + b.contribution, 0);
    expect(sum).toBeCloseTo(score, 0);
  });

  it("is monotonic in revenue at risk", () => {
    const low = scoreOpportunity(base).score;
    const high = scoreOpportunity({ ...base, revenueAtRisk: 500_000 }).score;
    expect(high).toBeGreaterThan(low);
  });

  it("respects custom weights", () => {
    const onlyFrequency = scoreOpportunity(base, {
      ...DEFAULT_WEIGHTS,
      frequency: 1,
      trendVelocity: 0,
      revenueAtRisk: 0,
      severity: 0,
      urgency: 0,
      confidence: 0,
      businessImpact: 0,
      segmentWeight: 0,
    });
    expect(onlyFrequency.breakdown.frequency.contribution).toBeCloseTo(onlyFrequency.score, 1);
  });

  it("handles zero signals without NaN", () => {
    const zero = scoreOpportunity({
      frequency: 0,
      trendVelocity: -1,
      revenueAtRisk: 0,
      severity: 0,
      urgency: 0,
      confidence: 0,
      businessImpact: 0,
      segmentWeight: 0,
    });
    expect(Number.isFinite(zero.score)).toBe(true);
  });
});

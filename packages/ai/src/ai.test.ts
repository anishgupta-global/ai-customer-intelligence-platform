import { describe, expect, it } from "vitest";
import { EMBEDDING_DIM } from "@acip/core";
import { embedText } from "./embed";
import { mockEnrich } from "./mock";
import { mockRecommendation } from "./recommend";
import { EnrichmentSchema } from "./schema";

describe("mockEnrich", () => {
  it("classifies a payment bug as negative/high with revenue risk from ARR", () => {
    const e = mockEnrich({
      externalId: "1",
      source: "zendesk",
      message: "Checkout fails with a PayPal timeout error, we lost orders.",
      company: { plan: "enterprise", arr: 100_000 },
    });
    EnrichmentSchema.parse(e);
    expect(e.sentiment).toBe("negative");
    expect(e.intent).toBe("bug_report");
    expect(e.severity).toBe("high");
    expect(e.segment).toBe("enterprise");
    expect(e.revenueRisk).toBe(15_000);
    expect(e.topic).toBe("checkout & payments");
    expect(Object.keys(e.rationale).length).toBeGreaterThan(0);
  });

  it("classifies churn signals at 50% of ARR", () => {
    const e = mockEnrich({
      externalId: "2",
      source: "intercom",
      message: "Too expensive, we are switching to Flowmate and cancelling.",
      company: { plan: "pro", arr: 20_000 },
    });
    expect(e.intent).toBe("churn_risk");
    expect(e.revenueRisk).toBe(10_000);
    expect(e.competitorMention).toBe("Flowmate");
  });

  it("classifies praise as positive with no revenue risk", () => {
    const e = mockEnrich({
      externalId: "3",
      source: "webhook",
      message: "Love the new dashboard, it is amazing. Thank you!",
    });
    expect(e.sentiment).toBe("positive");
    expect(e.intent).toBe("praise");
    expect(e.revenueRisk).toBeUndefined();
  });
});

describe("embedText (hash provider)", () => {
  it("is deterministic, normalized, and correctly sized", async () => {
    const a = await embedText("checkout paypal timeout error");
    const b = await embedText("checkout paypal timeout error");
    expect(a.vec).toHaveLength(EMBEDDING_DIM);
    expect(a.vec).toEqual(b.vec);
    const norm = Math.sqrt(a.vec.reduce((acc, v) => acc + v * v, 0));
    expect(norm).toBeCloseTo(1, 5);
  });

  it("scores similar texts closer than unrelated texts", async () => {
    const cos = (x: number[], y: number[]) => x.reduce((acc, v, i) => acc + v * y[i], 0);
    const a = (await embedText("paypal checkout payment timeout error")).vec;
    const b = (await embedText("checkout fails with paypal timeout")).vec;
    const c = (await embedText("please add dark mode theme to the app")).vec;
    expect(cos(a, b)).toBeGreaterThan(cos(a, c));
  });
});

describe("mockRecommendation", () => {
  it("produces grounded text from cluster stats", () => {
    const r = mockRecommendation({
      clusterTitle: "checkout & payments",
      clusterKind: "bug",
      itemCount: 12,
      score: 78,
      revenueAtRisk: 54_000,
      trendVelocity: 0.41,
      segments: { enterprise: 8, smb: 4 },
      topRootCauses: ["reported failure in checkout & payments"],
      sampleMessages: ["PayPal times out"],
    });
    expect(r.problem).toContain("12 reports");
    expect(r.problem).toContain("54,000");
    expect(r.affected).toContain("enterprise");
    expect(r.confidence).toBeGreaterThan(0.5);
    expect(r.confidence).toBeLessThanOrEqual(0.9);
  });
});

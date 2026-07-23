import type { NormalizedFeedback } from "@acip/core";
import type { EnrichmentResult } from "./schema";

const NEG =
  /crash|error|broken|fail|timeout|time.?out|slow|bug|cancel|refund|angry|frustrat|terrible|worst|stuck|confus|annoy|charge[ds]? twice|lost/i;
const POS = /love|great|awesome|amazing|thank|perfect|excellent|fantastic/i;
const FEATURE_REQ =
  /wish|please add|would be great|feature request|can you add|need (the )?ability|missing|add support/i;
const CHURN = /cancel|switch(ing)? to|competitor|churn|leaving|downgrade/i;
const QUESTION = /\?|how do i|how to|where can i/i;

const TOPIC_MAP: [RegExp, string, string][] = [
  [/paypal|checkout|payment|card|billing|invoice|charge/i, "checkout & payments", "payments"],
  [/onboard|sign.?up|signup|register|getting started|first login/i, "onboarding", "onboarding"],
  [/slow|crash|freez|lag|performance|load time|latency/i, "performance & stability", "performance"],
  [/price|pricing|expensive|cost|per seat|per-seat|renewal/i, "pricing", "billing"],
  [/dark mode|theme|design|layout|font|button|ui\b|interface/i, "ui & design", "ui"],
  [/export|report|csv|dashboard|analytics/i, "reporting & exports", "analytics"],
  // Extended coverage — appended so the entries above keep priority.
  [/notification|email alert|push alert|reminder|digest/i, "notifications", "notifications"],
  [/integrat|api\b|webhook|zapier|connect to|sync with/i, "integrations & API", "integrations"],
  [/mobile|android|ios|app store|play store|phone/i, "mobile app", "mobile"],
  [/login|log ?in|password|2fa|two.?factor|\bsso\b|authenticat/i, "login & auth", "auth"],
  [/search|filter|sort|find (a|the|my)/i, "search & filtering", "search"],
  [/support|response time|agent|help ?desk|ticket queue/i, "support experience", "support"],
  [/security|privacy|gdpr|data breach|permission|compliance/i, "security & privacy", "security"],
];

/**
 * Deterministic keyword-based enrichment. Zero cost, no API keys — used as the
 * default provider so demos and tests run without external dependencies.
 */
export function mockEnrich(item: NormalizedFeedback): EnrichmentResult {
  const msg = item.message;
  const rationale: Record<string, string> = {};

  const isFeature = FEATURE_REQ.test(msg);
  const isChurn = CHURN.test(msg);
  const isNeg = NEG.test(msg);
  const isPos = POS.test(msg) && !isNeg;

  const sentiment = isPos ? "positive" : isNeg || isChurn ? "negative" : "neutral";
  rationale.sentiment = `keyword match (${sentiment})`;

  let intent = "other";
  if (isChurn) intent = "churn_risk";
  else if (/crash|error|bug|broken|fail|timeout|time.?out/i.test(msg)) intent = "bug_report";
  else if (isFeature) intent = "feature_request";
  else if (isPos) intent = "praise";
  else if (QUESTION.test(msg)) intent = "question";
  else if (isNeg) intent = "complaint";
  rationale.intent = "strongest matching keyword group";

  const topicHit = TOPIC_MAP.find(([re]) => re.test(msg));
  const topic = topicHit?.[1] ?? "general";
  const productArea = topicHit?.[2] ?? "general";

  const critical =
    /data loss|cannot log ?in|can'?t log ?in|charge[ds]? twice|security|down for/i.test(msg);
  const severity = critical
    ? "critical"
    : intent === "bug_report" || isChurn
      ? "high"
      : isNeg
        ? "medium"
        : "low";
  const urgency = critical
    ? "critical"
    : isChurn
      ? "high"
      : severity === "high"
        ? "high"
        : isNeg
          ? "medium"
          : "low";

  const plan = (item.company?.plan ?? item.plan ?? "").toLowerCase();
  const segment = plan.includes("enterprise")
    ? "enterprise"
    : plan.includes("pro") || plan.includes("business")
      ? "smb"
      : plan
        ? "free"
        : undefined;

  const arr = item.company?.arr ?? 0;
  let revenueRisk: number | undefined;
  if (sentiment === "negative" && arr > 0) {
    revenueRisk = Math.round(arr * (isChurn ? 0.5 : severity === "critical" ? 0.25 : 0.15));
    rationale.revenueRisk = `ARR ${arr} × ${isChurn ? "50% churn-signal" : "severity"} factor`;
  }

  const competitor = msg.match(/switch(?:ing)? to (\w+)/i)?.[1];

  return {
    intent,
    sentiment,
    emotion: isPos ? "delighted" : isChurn ? "angry" : isNeg ? "frustrated" : "neutral",
    urgency,
    topic,
    feature: topicHit ? topic : undefined,
    journeyStage: item.journeyStage ?? (topic === "onboarding" ? "onboarding" : "unknown"),
    segment,
    severity,
    rootCause: intent === "bug_report" ? `reported failure in ${topic}` : undefined,
    competitorMention: competitor,
    productArea,
    category:
      intent === "bug_report"
        ? "bug"
        : intent === "feature_request"
          ? "feature_request"
          : topic === "pricing"
            ? "pricing"
            : intent === "praise"
              ? "praise"
              : isNeg
                ? "ux"
                : "other",
    businessImpact: revenueRisk ? `estimated ${revenueRisk} at risk` : undefined,
    revenueRisk,
    suggestedLabels: [topic.split(" ")[0], intent, severity].filter(Boolean),
    confidence: topicHit ? 0.75 : 0.55,
    rationale,
  };
}

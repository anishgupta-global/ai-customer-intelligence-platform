import { env } from "@acip/shared";
import type { NormalizedFeedback } from "@acip/core";
import { completeJson, type LlmUsage } from "./llm";
import { mockEnrich } from "./mock";
import { redactPii } from "./pii";
import { estimateCostUsd } from "./pricing";
import { EnrichmentSchema, type EnrichmentResult } from "./schema";
import { ENRICH_PROMPT_VERSION, ENRICH_SYSTEM_PROMPT } from "./prompts/enrich-v1";

export interface EnrichOutput {
  enrichment: EnrichmentResult;
  provider: string;
  model: string;
  promptVersion: string;
  usage?: LlmUsage;
  costUsd: number;
}

/** One structured call extracts all fields at once — never one call per field. */
export async function enrichItem(item: NormalizedFeedback): Promise<EnrichOutput> {
  if (env.LLM_PROVIDER === "mock") {
    return {
      enrichment: mockEnrich(item),
      provider: "mock",
      model: "mock",
      promptVersion: ENRICH_PROMPT_VERSION,
      costUsd: 0,
    };
  }

  // Redact PII before any text leaves the box for an external LLM.
  const message = env.PII_REDACTION ? redactPii(item.message) : item.message;
  const user = JSON.stringify({
    message,
    source: item.source,
    channel: item.channel,
    language: item.language,
    customer: item.customer,
    company: item.company,
    plan: item.plan,
    journeyStage: item.journeyStage,
    productVersion: item.productVersion,
  });

  const result = await completeJson(ENRICH_SYSTEM_PROMPT, user);
  const enrichment = EnrichmentSchema.parse(result.json);
  const usage = result.usage;
  return {
    enrichment,
    provider: env.LLM_PROVIDER,
    model: result.model,
    promptVersion: ENRICH_PROMPT_VERSION,
    usage,
    costUsd: usage ? estimateCostUsd(result.model, usage.inputTokens, usage.outputTokens) : 0,
  };
}

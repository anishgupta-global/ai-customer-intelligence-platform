import { env } from "@acip/shared";
import type { NormalizedFeedback } from "@acip/core";
import { completeJson } from "./llm";
import { mockEnrich } from "./mock";
import { EnrichmentSchema, type EnrichmentResult } from "./schema";
import { ENRICH_PROMPT_VERSION, ENRICH_SYSTEM_PROMPT } from "./prompts/enrich-v1";

export interface EnrichOutput {
  enrichment: EnrichmentResult;
  model: string;
  promptVersion: string;
}

/** One structured call extracts all fields at once — never one call per field. */
export async function enrichItem(item: NormalizedFeedback): Promise<EnrichOutput> {
  if (env.LLM_PROVIDER === "mock") {
    return { enrichment: mockEnrich(item), model: "mock", promptVersion: ENRICH_PROMPT_VERSION };
  }

  const user = JSON.stringify({
    message: item.message,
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
  return { enrichment, model: result.model, promptVersion: ENRICH_PROMPT_VERSION };
}

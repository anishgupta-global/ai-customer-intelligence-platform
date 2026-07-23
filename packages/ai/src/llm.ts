import { env, logger } from "@acip/shared";

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface LlmJsonResult {
  json: unknown;
  model: string;
  usage?: LlmUsage;
}

function extractJson(text: string): unknown {
  const stripped = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("no JSON object in LLM response");
  return JSON.parse(stripped.slice(start, end + 1));
}

export type LlmTier = "cheap" | "smart";

function anthropicModel(tier: LlmTier): string {
  return tier === "smart" ? env.ANTHROPIC_SMART_MODEL : env.ANTHROPIC_MODEL;
}

async function anthropicJson(system: string, user: string, tier: LlmTier): Promise<LlmJsonResult> {
  const model = anthropicModel(tier);
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!res.ok) throw new Error(`anthropic ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as {
    content: { type: string; text?: string }[];
    usage?: { input_tokens: number; output_tokens: number };
  };
  const text = data.content.find((c) => c.type === "text")?.text ?? "";
  return {
    json: extractJson(text),
    model,
    usage: data.usage
      ? { inputTokens: data.usage.input_tokens, outputTokens: data.usage.output_tokens }
      : undefined,
  };
}

async function openaiJson(system: string, user: string): Promise<LlmJsonResult> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${env.OPENAI_API_KEY ?? ""}`,
    },
    body: JSON.stringify({
      model: env.OPENAI_MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`openai ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as {
    choices: { message: { content: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
  };
  return {
    json: extractJson(data.choices[0]?.message?.content ?? ""),
    model: env.OPENAI_MODEL,
    usage: data.usage
      ? { inputTokens: data.usage.prompt_tokens, outputTokens: data.usage.completion_tokens }
      : undefined,
  };
}

/**
 * "Complete to JSON" call. Claude is the primary provider: tier="cheap" runs
 * Claude Haiku 4.5 for per-item enrichment, tier="smart" routes to Claude
 * Sonnet 5 for reasoning (recommendations, copilot). OpenAI is a drop-in
 * fallback and mock runs at $0 — the provider is selected by env. One repair
 * retry fires on malformed output before the job-level retry kicks in.
 */
export async function completeJson(
  system: string,
  user: string,
  opts: { tier?: LlmTier } = {},
): Promise<LlmJsonResult> {
  const provider = env.LLM_PROVIDER;
  const tier = opts.tier ?? "cheap";
  const call =
    provider === "anthropic"
      ? (s: string, u: string) => anthropicJson(s, u, tier)
      : provider === "openai"
        ? openaiJson
        : null;
  if (!call) throw new Error(`completeJson called with non-API provider "${provider}"`);
  try {
    return await call(system, user);
  } catch (err) {
    logger.warn({ err: String(err) }, "LLM call failed, retrying once with repair hint");
    return call(system, `${user}\n\nReturn ONLY a valid JSON object.`);
  }
}

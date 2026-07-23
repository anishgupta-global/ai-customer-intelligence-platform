import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

/** Minimal .env loader: checks cwd, then monorepo root, without overriding real env vars. */
function loadDotenv(): void {
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../../.env"),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  }
}
loadDotenv();

const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalString = z.preprocess(emptyToUndef, z.string().optional());

const EnvSchema = z.object({
  DATABASE_URL: z.string().default("postgres://postgres:postgres@localhost:5432/acip"),
  REDIS_URL: z.string().default("redis://localhost:6379"),

  // LLM
  LLM_PROVIDER: z.enum(["mock", "anthropic", "openai"]).default("mock"),
  ANTHROPIC_API_KEY: optionalString,
  /** Cheap tier for per-item enrichment. Claude Haiku 4.5. */
  ANTHROPIC_MODEL: z.string().default("claude-haiku-4-5"),
  /** Higher-reasoning tier used for recommendations + copilot. Claude Sonnet 5. */
  ANTHROPIC_SMART_MODEL: z.string().default("claude-sonnet-5"),
  OPENAI_API_KEY: optionalString,
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),
  EMBEDDINGS_PROVIDER: z.enum(["hash", "openai"]).default("hash"),

  // Security
  /** Required to store native-connector credentials; without it, secret-bearing connectors are refused. */
  ENCRYPTION_KEY: optionalString,
  RATE_LIMIT_PER_MIN: z.coerce.number().default(120),
  COPILOT_RATE_LIMIT_PER_MIN: z.coerce.number().default(10),
  /** If set, generic webhook requests must carry a valid X-Signature HMAC-SHA256 header. */
  WEBHOOK_HMAC_SECRET: optionalString,
  /** If set, Slack Events webhooks are verified against Slack's signing scheme. */
  SLACK_SIGNING_SECRET: optionalString,
  PII_REDACTION: z
    .preprocess((v) => (typeof v === "string" ? v === "true" : v), z.boolean())
    .default(true),

  // API
  API_PORT: z.coerce.number().default(4000),
  API_KEY: optionalString,
  DEFAULT_ORG_NAME: z.string().default("Demo Org"),
  LOG_LEVEL: z.string().default("info"),

  // Reliability
  CONNECTOR_MAX_FAILURES: z.coerce.number().default(5),

  // Cost control
  /** Per-org daily LLM spend ceiling (USD). 0 = unlimited. Enrichment stops when exceeded. */
  LLM_DAILY_BUDGET_USD: z.coerce.number().default(0),

  // Automation cadence
  SYNC_INTERVAL_MIN: z.coerce.number().default(5),
  TREND_MIN_ITEMS: z.coerce.number().default(5),
  TREND_MIN_VELOCITY: z.coerce.number().default(0.5),
  RECOMMEND_TOP_N: z.coerce.number().default(10),
  RECOMMEND_MIN_ITEMS: z.coerce.number().default(3),
  DIGEST_CRON: z.string().default("0 8 * * 1"),

  // Outbound notifications
  SLACK_WEBHOOK_URL: optionalString,
  SMTP_URL: optionalString,
  DIGEST_FROM_EMAIL: z.string().default("digest@localhost"),
  DIGEST_TO_EMAIL: optionalString,

  // Exports
  GITHUB_TOKEN: optionalString,
  GITHUB_REPO: optionalString,
  JIRA_BASE_URL: optionalString,
  JIRA_EMAIL: optionalString,
  JIRA_API_TOKEN: optionalString,
  JIRA_PROJECT_KEY: optionalString,

  // Copilot
  COPILOT_MAX_TOOL_CALLS: z.coerce.number().default(5),
});

export type Env = z.infer<typeof EnvSchema>;
export const env: Env = EnvSchema.parse(process.env);

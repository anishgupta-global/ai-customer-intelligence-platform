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

const EnvSchema = z.object({
  DATABASE_URL: z.string().default("postgres://postgres:postgres@localhost:5432/acip"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  LLM_PROVIDER: z.enum(["mock", "anthropic", "openai"]).default("mock"),
  ANTHROPIC_API_KEY: z.preprocess(emptyToUndef, z.string().optional()),
  ANTHROPIC_MODEL: z.string().default("claude-haiku-4-5"),
  OPENAI_API_KEY: z.preprocess(emptyToUndef, z.string().optional()),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),
  EMBEDDINGS_PROVIDER: z.enum(["hash", "openai"]).default("hash"),
  API_PORT: z.coerce.number().default(4000),
  API_KEY: z.preprocess(emptyToUndef, z.string().optional()),
  DEFAULT_ORG_NAME: z.string().default("Demo Org"),
  LOG_LEVEL: z.string().default("info"),
});

export type Env = z.infer<typeof EnvSchema>;
export const env: Env = EnvSchema.parse(process.env);

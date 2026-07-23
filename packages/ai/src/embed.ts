import { EMBEDDING_DIM } from "@acip/core";
import { env } from "@acip/shared";

/** FNV-1a 32-bit hash. */
function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Local feature-hashing embedding: unigrams + bigrams hashed into EMBEDDING_DIM
 * buckets with a sign bit, then L2-normalized. Deterministic, zero-cost, and
 * good enough for demo-grade cosine clustering. Swap to a real provider via env.
 */
function hashEmbed(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9äöüß\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);
  const grams = [...tokens];
  for (let i = 0; i < tokens.length - 1; i++) grams.push(`${tokens[i]}_${tokens[i + 1]}`);
  for (const g of grams) {
    const h = fnv1a(g);
    const idx = h % EMBEDDING_DIM;
    const sign = (h >>> 16) & 1 ? 1 : -1;
    vec[idx] += sign;
  }
  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

async function openaiEmbed(text: string): Promise<number[]> {
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${env.OPENAI_API_KEY ?? ""}`,
    },
    body: JSON.stringify({
      model: "text-embedding-3-small",
      input: text.slice(0, 8000),
      dimensions: EMBEDDING_DIM,
    }),
  });
  if (!res.ok) throw new Error(`openai embeddings ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { data: { embedding: number[] }[] };
  return data.data[0].embedding;
}

export interface EmbedOutput {
  vec: number[];
  model: string;
}

export async function embedText(text: string): Promise<EmbedOutput> {
  if (env.EMBEDDINGS_PROVIDER === "openai") {
    return { vec: await openaiEmbed(text), model: "text-embedding-3-small" };
  }
  return { vec: hashEmbed(text), model: "hash-v1" };
}

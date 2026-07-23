/** USD per 1M tokens [input, output]. Approximate list prices; override as needed. */
const PRICING: Record<string, [number, number]> = {
  // Claude — primary provider (cheap tier: Haiku 4.5 · smart tier: Sonnet 5)
  "claude-haiku-4-5": [1, 5],
  "claude-sonnet-5": [3, 15],
  "claude-sonnet-4-5": [3, 15],
  "gpt-4o-mini": [0.15, 0.6],
  "gpt-4o": [2.5, 10],
  mock: [0, 0],
  "hash-v1": [0, 0],
};

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const [inRate, outRate] = PRICING[model] ?? [1, 5];
  return (inputTokens * inRate + outputTokens * outRate) / 1_000_000;
}

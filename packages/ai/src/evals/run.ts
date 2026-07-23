import { readFileSync } from "node:fs";
import { join } from "node:path";
import { enrichItem } from "../enrich";

interface GoldenItem {
  message: string;
  intent: string;
  sentiment: string;
}

/**
 * Enrichment accuracy eval against a labeled golden set. Runs against whatever
 * LLM_PROVIDER is configured (mock by default, so it runs offline in CI and
 * gates prompt changes). Exits non-zero below the accuracy thresholds.
 */
async function main() {
  const golden = JSON.parse(readFileSync(join(__dirname, "golden.json"), "utf8")) as GoldenItem[];

  let intentHits = 0;
  let sentimentHits = 0;
  const misses: string[] = [];

  for (const g of golden) {
    const { enrichment } = await enrichItem({
      externalId: "eval",
      source: "eval",
      message: g.message,
    });
    const intentOk = enrichment.intent === g.intent;
    const sentimentOk = enrichment.sentiment === g.sentiment;
    if (intentOk) intentHits++;
    if (sentimentOk) sentimentHits++;
    if (!intentOk || !sentimentOk) {
      misses.push(
        `  "${g.message.slice(0, 50)}..." intent=${enrichment.intent}(exp ${g.intent}) sentiment=${enrichment.sentiment}(exp ${g.sentiment})`,
      );
    }
  }

  const intentAcc = intentHits / golden.length;
  const sentimentAcc = sentimentHits / golden.length;
  const INTENT_THRESHOLD = 0.7;
  const SENTIMENT_THRESHOLD = 0.85;

  console.log(`\nEnrichment eval over ${golden.length} labeled items:`);
  console.log(
    `  intent accuracy:    ${(intentAcc * 100).toFixed(1)}% (threshold ${INTENT_THRESHOLD * 100}%)`,
  );
  console.log(
    `  sentiment accuracy: ${(sentimentAcc * 100).toFixed(1)}% (threshold ${SENTIMENT_THRESHOLD * 100}%)`,
  );
  if (misses.length) console.log("misses:\n" + misses.join("\n"));

  if (intentAcc < INTENT_THRESHOLD || sentimentAcc < SENTIMENT_THRESHOLD) {
    console.error("\nEval FAILED: accuracy below threshold.");
    process.exit(1);
  }
  console.log("\nEval PASSED.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

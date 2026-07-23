/**
 * Regenerates demo-data.json from the seeded mock dataset (run from apps/worker
 * so @acip/* resolve): node apps/worker/gen-demo-data.mjs
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDataset } from "./mock-dataset.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const data = buildDataset();
writeFileSync(join(root, "demo-data.json"), JSON.stringify(data));
const s = data.summary;
console.log(
  `wrote demo-data.json — ${s.totalItems} items · ${s.itemsLast7d} last 7d (${s.itemsWow}% WoW) · ${s.clusterCount} themes · $${Math.round(s.revenueAtRisk).toLocaleString("en-US")} at risk · ${s.alerts.length} alerts · corpus ${data.corpus.length}`,
);

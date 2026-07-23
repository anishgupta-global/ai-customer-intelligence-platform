#!/usr/bin/env node
/**
 * Seeds the platform with sample feedback via the public ingestion API,
 * exactly the way an external system would. Requires api + worker running.
 *
 *   node scripts/demo.mjs [apiUrl]
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const apiUrl = process.argv[2] ?? process.env.API_URL ?? "http://localhost:4000";
const file = join(dirname(fileURLToPath(import.meta.url)), "../examples/sample-feedback.json");
const payload = JSON.parse(readFileSync(file, "utf8"));

const headers = { "content-type": "application/json" };
if (process.env.API_KEY) headers["x-api-key"] = process.env.API_KEY;

const res = await fetch(`${apiUrl}/v1/ingest/items`, {
  method: "POST",
  headers,
  body: JSON.stringify(payload),
});

if (!res.ok) {
  console.error(`Ingestion failed: ${res.status} ${await res.text()}`);
  process.exit(1);
}

const body = await res.json();
console.log(`Accepted ${body.accepted} feedback items.`);
console.log("The worker will enrich, embed, cluster and score them within seconds.");
console.log(`Dashboard:      http://localhost:3000`);
console.log(`Opportunities:  ${apiUrl}/v1/opportunities`);

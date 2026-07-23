/**
 * Local demo API — serves the seeded mock dataset (real @acip/ai + @acip/core
 * pipeline over ~1,400 items across 14 days) in the JSON shape apps/web expects,
 * on :4000. Lets the dashboard be seen live without Docker/Postgres/Redis.
 * The full deployment uses apps/api + apps/worker + Postgres(pgvector) + Redis.
 *
 *   node apps/worker/local-demo.mjs
 */
import http from "node:http";
import { buildDataset } from "./mock-dataset.mjs";

const { summary, corpus } = buildDataset();
const recStatus = {};

const STOP = new Set(
  "the a an is are was to of for in on and or we our i you it that this my with not but".split(" "),
);
function copilot(q) {
  const terms = (q.toLowerCase().match(/[a-z]+/g) || []).filter(
    (t) => t.length > 2 && !STOP.has(t),
  );
  const scored = corpus.map((c) => {
    const hay = (c.message + " " + c.topic + " " + c.intent).toLowerCase();
    let s = 0;
    for (const t of terms) if (hay.includes(t)) s++;
    if (
      c.sentiment === "negative" &&
      (terms.includes("churn") || terms.includes("cancel") || terms.includes("pain"))
    )
      s += 0.5;
    return { c, s };
  });
  scored.sort((a, b) => b.s - a.s);
  const pick = scored
    .filter((x) => x.s > 0)
    .slice(0, 5)
    .map((x) => x.c);
  const hits = pick.length ? pick : corpus.filter((c) => c.sentiment === "negative").slice(0, 5);
  const lines = ["Top opportunities right now:"];
  for (const o of summary.topOpportunities.slice(0, 3))
    lines.push(
      `- ${o.title} (score ${o.score}, ${o.recent} reports this week, $${Math.round(o.revenueAtRisk).toLocaleString("en-US")} at risk)`,
    );
  lines.push("", "Most relevant feedback for your question:");
  for (const h of hits)
    lines.push(`- [${h.id}] (${h.source}, ${h.sentiment}) "${h.message.slice(0, 150)}"`);
  lines.push(
    "",
    "(mock copilot: deterministic retrieval — set LLM_PROVIDER=anthropic for full reasoning)",
  );
  return { answer: lines.join("\n"), citations: hits.map((h) => h.id), mode: "mock" };
}

function withStatus() {
  return {
    ...summary,
    topRecommendations: summary.topRecommendations.map((r) => ({
      ...r,
      status: recStatus[r.id] ?? r.status,
    })),
  };
}

function send(res, code, body) {
  res.writeHead(code, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
    "access-control-allow-headers": "content-type,x-api-key,authorization",
  });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const url = (req.url ?? "").split("?")[0];
  if (req.method === "OPTIONS") return send(res, 204, {});
  try {
    if (url === "/healthz") return send(res, 200, { status: "ok", database: "in-memory" });
    if (url === "/v1/dashboard/summary") return send(res, 200, withStatus());
    if (url === "/v1/opportunities")
      return send(res, 200, { opportunities: summary.topOpportunities });
    if (url === "/v1/copilot/query" && req.method === "POST") {
      let raw = "";
      for await (const c of req) raw += c;
      return send(res, 200, copilot(JSON.parse(raw || "{}").question ?? ""));
    }
    const patch = url.match(/^\/v1\/recommendations\/(.+)$/);
    if (patch && req.method === "PATCH") {
      let raw = "";
      for await (const c of req) raw += c;
      recStatus[patch[1]] = JSON.parse(raw || "{}").status ?? "proposed";
      return send(res, 200, { id: patch[1], status: recStatus[patch[1]] });
    }
    return send(res, 404, { error: "not found" });
  } catch (err) {
    return send(res, 500, { error: String(err) });
  }
});

server.listen(4000, () => {
  console.log(
    `local demo API on http://localhost:4000 — ${summary.totalItems} items · ${summary.itemsLast7d} last 7d · ${summary.clusterCount} themes · ${summary.alerts.length} alerts`,
  );
});

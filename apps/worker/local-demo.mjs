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
const money = (v) =>
  v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" : "$" + Math.round(v).toLocaleString("en-US");

// Intent-aware retrieval: a "what to build" question surfaces feature requests,
// a churn question surfaces churn/pricing signals, etc. — not just keyword hits.
function copilot(q) {
  const qlc = q.toLowerCase();
  const terms = (qlc.match(/[a-z]+/g) || []).filter((t) => t.length > 2 && !STOP.has(t));
  const wantFeature = /(feature|build|next|request|roadmap|improv|prioriti|wish|missing)/.test(qlc);
  const wantChurn = /(churn|cancel|leav|retention|switch|downgrade|renew)/.test(qlc);
  const wantEnterprise = /(enterprise|segment|account)/.test(qlc);

  const scored = corpus.map((c) => {
    const hay = (c.message + " " + c.topic + " " + c.intent).toLowerCase();
    let s = 0;
    for (const t of terms) if (hay.includes(t)) s++;
    if (wantFeature && c.intent === "feature_request") s += 3;
    if (wantChurn && c.intent === "churn_risk") s += 3;
    if (wantEnterprise && c.segment === "enterprise") s += 1.5;
    return { c, s };
  });
  scored.sort((a, b) => b.s - a.s);
  let hits = scored
    .filter((x) => x.s > 0)
    .slice(0, 5)
    .map((x) => x.c);
  if (!hits.length) {
    const pool = wantFeature
      ? corpus.filter((c) => c.intent === "feature_request")
      : wantChurn
        ? corpus.filter((c) => c.intent === "churn_risk")
        : corpus.filter((c) => c.sentiment === "negative");
    hits = (pool.length ? pool : corpus).slice(0, 5);
  }

  const lines = [];
  if (wantFeature && (summary.featureThemes ?? []).length) {
    lines.push("Most-requested features this week:");
    for (const f of summary.featureThemes.slice(0, 5))
      lines.push(`- ${f.topic} — ${f.count} requests`);
  } else {
    lines.push("Top opportunities right now:");
    for (const o of summary.topOpportunities.slice(0, 3))
      lines.push(
        `- ${o.title} (score ${o.score}, ${o.recent} reports this week, ${money(o.revenueAtRisk)} at risk)`,
      );
  }
  lines.push(
    "",
    wantFeature ? "Representative requests:" : "Most relevant feedback for your question:",
  );
  for (const h of hits)
    lines.push(`- [${h.id}] (${h.source}, ${h.sentiment}) "${h.message.slice(0, 150)}"`);
  lines.push(
    "",
    "(grounded retrieval preview — the deployed copilot runs on Claude with tool-calling for full reasoning)",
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

/**
 * Local demo API — runs the REAL mock pipeline (enrichment, embeddings, scoring,
 * recommendations from @acip/ai + @acip/core) over the sample dataset, entirely
 * in memory, and serves the same JSON shape apps/web expects on :4000.
 *
 * This exists ONLY so the dashboard can be seen live without Docker/Postgres/Redis.
 * The full deployment uses apps/api + apps/worker + Postgres(pgvector) + Redis.
 *
 *   node apps/worker/local-demo.mjs      (from the repo root or apps/worker)
 */
import http from "node:http";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as ai from "@acip/ai";
import * as core from "@acip/core";

const __dirname = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(
  readFileSync(join(__dirname, "../../examples/sample-feedback.json"), "utf8"),
).items;

const cosine = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const hashOf = (msg) =>
  createHash("sha256").update(msg.trim().toLowerCase()).digest("hex").slice(0, 32);

const items = [];
const clusters = [];
let n = 0;

async function ingest(raw) {
  const id = `${raw.source}-${String(raw.externalId ?? ++n).slice(0, 10)}`;
  const hash = hashOf(raw.message);
  const dup = items.find((i) => i.hash === hash);
  const enrichment = dup ? dup.enrichment : ai.mockEnrich(raw);
  const item = {
    id,
    source: raw.source,
    message: raw.message,
    ts: new Date().toISOString(),
    enrichment,
    status: dup ? "duplicate" : "clustered",
    hash,
  };
  items.push(item);
  if (dup) return;

  // NOTE: production clusters by embedding similarity (pgvector, cosine >= threshold).
  // Local hash embeddings are too weak to merge short texts, so this demo groups by
  // the topic the mock enrichment assigns — a deterministic, representative stand-in.
  const existing = clusters.find((c) => c.title === enrichment.topic);
  if (existing) {
    existing.members.push(item);
  } else {
    clusters.push({
      id: `cl-${clusters.length + 1}`,
      title: enrichment.topic,
      kind: enrichment.category,
      members: [item],
    });
  }
}

const LEVEL = core.LEVEL_SCORE;
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function scoreClusters() {
  return clusters
    .map((c) => {
      const es = c.members.map((m) => m.enrichment);
      const segments = {};
      for (const e of es)
        segments[e.segment ?? "unknown"] = (segments[e.segment ?? "unknown"] ?? 0) + 1;
      const revenueAtRisk = es.reduce((s, e) => s + (e.revenueRisk ?? 0), 0);
      const signals = {
        frequency: c.members.length,
        trendVelocity: 1,
        revenueAtRisk,
        severity: avg(es.map((e) => LEVEL[e.severity] ?? 0.25)),
        urgency: avg(es.map((e) => LEVEL[e.urgency] ?? 0.25)),
        confidence: avg(es.map((e) => e.confidence)),
        businessImpact: es.length
          ? es.filter((e) => (e.revenueRisk ?? 0) > 0).length / es.length
          : 0,
        segmentWeight: es.length ? (segments.enterprise ?? 0) / es.length : 0,
      };
      const { score, breakdown } = core.scoreOpportunity(signals, core.DEFAULT_WEIGHTS);
      return {
        id: `op-${c.id}`,
        clusterId: c.id,
        title: c.title,
        kind: c.kind,
        itemCount: c.members.length,
        score,
        scoreBreakdown: breakdown,
        revenueAtRisk,
        affectedSegments: segments,
        status: "open",
        updatedAt: new Date().toISOString(),
        _cluster: c,
        _signals: signals,
      };
    })
    .sort((a, b) => b.score - a.score);
}

const recStatus = {};

function recommendations(opps) {
  return opps
    .filter((o) => o.itemCount >= 2)
    .slice(0, 5)
    .map((o) => {
      const es = o._cluster.members.map((m) => m.enrichment);
      const rootCauses = [...new Set(es.map((e) => e.rootCause).filter(Boolean))];
      const text = ai.mockRecommendation({
        clusterTitle: o.title,
        clusterKind: o.kind,
        itemCount: o.itemCount,
        score: o.score,
        revenueAtRisk: o.revenueAtRisk,
        trendVelocity: 0.4,
        segments: o.affectedSegments,
        topRootCauses: rootCauses.slice(0, 3),
        sampleMessages: o._cluster.members.slice(0, 5).map((m) => m.message.slice(0, 400)),
      });
      const id = `rec-${o.clusterId}`;
      return {
        id,
        clusterId: o.clusterId,
        clusterTitle: o.title,
        ...text,
        revenueRisk: o.revenueAtRisk,
        evidenceItemIds: o._cluster.members.map((m) => m.id),
        evidenceCount: o._cluster.members.length,
        status: recStatus[id] ?? "proposed",
      };
    });
}

function summary() {
  const opps = scoreClusters();
  const recs = recommendations(opps);
  const sentiment = {};
  for (const i of items)
    sentiment[i.enrichment.sentiment] = (sentiment[i.enrichment.sentiment] ?? 0) + 1;
  return {
    totalItems: items.length,
    itemsLast7d: items.length,
    sentiment,
    clusterCount: clusters.length,
    revenueAtRisk: opps.reduce((s, o) => s + o.revenueAtRisk, 0),
    topOpportunities: opps.slice(0, 6).map(strip),
    topRecommendations: recs.map(({ evidenceItemIds, ...r }) => r),
    alerts: [],
    recentItems: [...items]
      .reverse()
      .slice(0, 8)
      .map((i) => ({
        id: i.id,
        source: i.source,
        message: i.message.slice(0, 140),
        ts: i.ts,
        sentiment: i.enrichment.sentiment,
        topic: i.enrichment.topic,
      })),
  };
}

const strip = (o) => {
  const { _cluster, _signals, scoreBreakdown, ...rest } = o;
  return rest;
};

async function copilot(question) {
  const { vec } = await ai.embedText(question);
  const scored = await Promise.all(
    items
      .filter((i) => i.status !== "duplicate")
      .map(async (i) => ({ i, sim: cosine((await ai.embedText(i.message)).vec, vec) })),
  );
  const hits = scored
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 4)
    .map((x) => x.i);
  const opps = scoreClusters().slice(0, 3);
  const lines = ["Top opportunities right now:"];
  for (const o of opps)
    lines.push(
      `- ${o.title} (score ${o.score}, ${o.itemCount} reports, $${Math.round(o.revenueAtRisk).toLocaleString("en-US")} at risk)`,
    );
  lines.push("", "Most relevant feedback for your question:");
  for (const h of hits)
    lines.push(`- [${h.id}] (${h.source}, ${h.enrichment.sentiment}) "${h.message.slice(0, 150)}"`);
  lines.push(
    "",
    "(mock copilot: deterministic retrieval — set LLM_PROVIDER=anthropic for full reasoning)",
  );
  return { answer: lines.join("\n"), citations: hits.map((h) => h.id), mode: "mock" };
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
    if (url === "/v1/dashboard/summary") return send(res, 200, summary());
    if (url === "/v1/opportunities")
      return send(res, 200, { opportunities: scoreClusters().map(strip) });
    if (url === "/v1/items")
      return send(res, 200, { items: items.map((i) => ({ ...i, hash: undefined })) });
    if (url === "/v1/copilot/query" && req.method === "POST") {
      let raw = "";
      for await (const c of req) raw += c;
      const q = JSON.parse(raw || "{}").question ?? "";
      return send(res, 200, await copilot(q));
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

async function main() {
  for (const raw of sample) await ingest(raw);
  const s = summary();
  server.listen(4000, () => {
    console.log(`local demo API on http://localhost:4000`);
    console.log(
      `ingested ${items.length} items · ${clusters.length} themes · $${Math.round(s.revenueAtRisk).toLocaleString("en-US")} at risk · top: ${s.topOpportunities[0]?.title}`,
    );
  });
}
main();

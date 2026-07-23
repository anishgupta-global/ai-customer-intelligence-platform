import { inArray } from "drizzle-orm";
import { db, feedbackItems } from "@acip/db";
import { env } from "@acip/shared";

interface RecommendationRow {
  id: string;
  problem: string;
  rootCause: string | null;
  affected: string | null;
  revenueRisk: number;
  recommendation: string;
  expectedImpact: string | null;
  confidence: number;
  evidenceItemIds: string[];
}

async function buildBody(rec: RecommendationRow): Promise<{ title: string; body: string }> {
  const evidence = rec.evidenceItemIds.length
    ? await db
        .select({
          id: feedbackItems.id,
          source: feedbackItems.source,
          message: feedbackItems.message,
        })
        .from(feedbackItems)
        .where(inArray(feedbackItems.id, rec.evidenceItemIds.slice(0, 3)))
    : [];
  const body = [
    `**Problem:** ${rec.problem}`,
    rec.rootCause ? `**Root cause:** ${rec.rootCause}` : "",
    rec.affected ? `**Affected:** ${rec.affected}` : "",
    rec.revenueRisk > 0
      ? `**Revenue at risk:** $${Math.round(rec.revenueRisk).toLocaleString("en-US")}`
      : "",
    `**Recommendation:** ${rec.recommendation}`,
    rec.expectedImpact ? `**Expected impact:** ${rec.expectedImpact}` : "",
    `**Confidence:** ${Math.round(rec.confidence * 100)}%`,
    "",
    "### Customer evidence",
    ...evidence.map((e) => `> (${e.source}, ${e.id.slice(0, 8)}) ${e.message.slice(0, 300)}`),
    "",
    "_Created by AI Customer Intelligence Platform._",
  ]
    .filter((l) => l !== "")
    .join("\n");
  return { title: `[Customer Intelligence] ${rec.problem.slice(0, 120)}`, body };
}

export async function exportToGithub(rec: RecommendationRow): Promise<string> {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) {
    throw new Error("GITHUB_TOKEN and GITHUB_REPO must be configured");
  }
  const { title, body } = await buildBody(rec);
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/issues`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "content-type": "application/json",
    },
    body: JSON.stringify({ title, body, labels: ["customer-intelligence"] }),
  });
  if (!res.ok) throw new Error(`github ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { html_url: string };
  return data.html_url;
}

export async function exportToJira(rec: RecommendationRow): Promise<string> {
  if (!env.JIRA_BASE_URL || !env.JIRA_EMAIL || !env.JIRA_API_TOKEN || !env.JIRA_PROJECT_KEY) {
    throw new Error(
      "JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN and JIRA_PROJECT_KEY must be configured",
    );
  }
  const { title, body } = await buildBody(rec);
  const auth = Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString("base64");
  // v2 API accepts plain-text descriptions (v3 requires ADF documents).
  const res = await fetch(`${env.JIRA_BASE_URL}/rest/api/2/issue`, {
    method: "POST",
    headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
    body: JSON.stringify({
      fields: {
        project: { key: env.JIRA_PROJECT_KEY },
        issuetype: { name: "Task" },
        summary: title,
        description: body,
      },
    }),
  });
  if (!res.ok) throw new Error(`jira ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { key: string };
  return `${env.JIRA_BASE_URL}/browse/${data.key}`;
}

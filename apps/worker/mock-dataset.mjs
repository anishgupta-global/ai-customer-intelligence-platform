/**
 * Seeded synthetic dataset — ~1,400 feedback items across 14 days — run through
 * the REAL mock pipeline (@acip/ai enrichment + @acip/core scoring). Produces a
 * scale-aware summary (KPIs with week-over-week deltas, a 14-day trend series,
 * emerging-issue alerts, ranked opportunities, grounded recommendations) so the
 * dashboard demonstrates the product at realistic volume without any live infra.
 *
 * Shared by local-demo.mjs (serves it) and gen-demo-data.mjs (writes demo-data.json).
 * Deterministic: same seed → same dataset, so the committed demo data is stable.
 */
import * as ai from "@acip/ai";
import * as core from "@acip/core";

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES =
  "Karin,Marco,Sofia,Anya,Lukas,Priya,Tomas,Lena,Diego,Nils,Mara,Jonas,Ines,Paul,Rui,Elif,Sven,Nadia,Ben,Clara".split(
    ",",
  );
const COMPS = "Flowmate,Rivet,Streamline,Cortex,Northwind,Bergmann".split(",");

/* Each group's messages carry the keywords the mock classifier maps to a topic,
   plus the sentiment cue (bug/churn/praise/feature words). weight controls theme
   size; recent skews toward the current week; spike pushes into the last 3 days. */
const GROUPS = [
  {
    weight: 15,
    recent: 0.72,
    spike: true,
    sources: ["zendesk", "intercom", "gmail", "webhook"],
    plans: ["enterprise", "business", "pro", null],
    tmpls: [
      "Checkout fails with a PayPal timeout on order #{ORD}, we lost the sale.",
      "Payment was declined incorrectly at checkout for invoice {INV}.",
      "We were charged twice for order #{ORD} — please refund.",
      "Card payment keeps failing during checkout since v{VER}.",
      "PayPal checkout times out every time, this is costing us ({CUST}).",
      "Billing charged the wrong amount on invoice {INV}.",
    ],
  },
  {
    weight: 12,
    recent: 0.6,
    spike: false,
    sources: ["intercom", "zendesk", "reddit"],
    plans: ["business", "pro", "enterprise"],
    tmpls: [
      "Pricing per seat is too expensive, considering switching to {COMP}.",
      "Renewal cost jumped again — we may cancel our subscription.",
      "The plan is too expensive for the value we get, thinking of leaving.",
      "We'll downgrade unless pricing comes down at renewal.",
      "Cost per seat no longer matches the value, evaluating {COMP}.",
    ],
  },
  {
    weight: 11,
    recent: 0.66,
    spike: false,
    sources: ["slack", "intercom", "typeform"],
    plans: ["enterprise", null, "pro"],
    tmpls: [
      "Onboarding is confusing, got stuck at the signup step.",
      "New user signup flow is unclear, our team almost gave up.",
      "Getting started guide is missing steps, first login failed.",
      "Registration was frustrating and slow for new members.",
    ],
  },
  {
    weight: 13,
    recent: 0.7,
    spike: true,
    sources: ["appstore", "googleplay", "zendesk"],
    plans: [null, "pro", "business"],
    tmpls: [
      "The app is really slow to load the dashboard lately.",
      "Reports page crashes after updating to v{VER}.",
      "Constant lag and freezes on large accounts, unusable.",
      "Performance has degraded badly, load times over 10s.",
    ],
  },
  {
    weight: 9,
    recent: 0.62,
    spike: false,
    sources: ["appstore", "googleplay", "reddit", "typeform"],
    plans: [null, "pro"],
    tmpls: [
      "Please add a dark mode, the bright theme hurts at night.",
      "The layout is cluttered and hard to navigate.",
      "Would love to customize the dashboard buttons and theme.",
      "The interface design feels dated, needs a refresh.",
    ],
  },
  {
    weight: 9,
    recent: 0.64,
    spike: false,
    sources: ["reddit", "webhook", "typeform"],
    plans: ["business", "pro", null],
    tmpls: [
      "Export to CSV is missing from reports, we need it weekly.",
      "Need the ability to schedule report exports.",
      "Dashboard export to PDF would help our board meetings.",
      "Analytics reporting needs custom date ranges.",
    ],
  },
  {
    weight: 7,
    recent: 0.7,
    spike: false,
    sources: ["intercom", "zendesk"],
    plans: ["pro", "business", null],
    tmpls: [
      "Email alerts are delayed by hours, we miss orders.",
      "Please add push notifications for new orders.",
      "The notification digest is too noisy, need controls.",
      "Reminder emails never arrive on time.",
    ],
  },
  {
    weight: 8,
    recent: 0.68,
    spike: false,
    sources: ["webhook", "reddit", "zendesk"],
    plans: ["enterprise", "business"],
    tmpls: [
      "Need a webhook to sync with our CRM integration.",
      "The API rate limits are too low for our integration.",
      "Please add a Zapier integration for our workflow.",
      "Integration with our data warehouse keeps failing.",
    ],
  },
  {
    weight: 8,
    recent: 0.72,
    spike: false,
    sources: ["appstore", "googleplay"],
    plans: [null, "pro"],
    tmpls: [
      "The mobile app crashes on Android after the update.",
      "iOS app is slow and drains battery quickly.",
      "Mobile app login fails on my phone every time.",
      "The Android app freezes when opening reports.",
    ],
  },
  {
    weight: 7,
    recent: 0.66,
    spike: false,
    sources: ["zendesk", "intercom"],
    plans: ["enterprise", "business", "pro"],
    tmpls: [
      "Login is broken, I get an error every time.",
      "Password reset email never arrives.",
      "Please add SSO and 2FA for our whole team.",
      "Two-factor authentication keeps locking us out.",
    ],
  },
  {
    weight: 6,
    recent: 0.6,
    sources: ["reddit", "typeform"],
    plans: [null, "pro"],
    tmpls: [
      "Search is slow and the results are irrelevant.",
      "Need better filters to find records quickly.",
      "Sorting by date doesn't work in the list view.",
      "Can't find old records, search needs work.",
    ],
  },
  {
    weight: 7,
    recent: 0.64,
    sources: ["zendesk", "intercom", "typeform"],
    plans: ["business", "enterprise", "pro"],
    tmpls: [
      "Support response time is too slow, we waited days.",
      "The support agent was unhelpful, very frustrating.",
      "Ticket queue takes forever, no updates.",
      "Help desk never followed up on our issue.",
    ],
  },
  {
    weight: 5,
    recent: 0.62,
    sources: ["zendesk", "webhook"],
    plans: ["enterprise", "business"],
    tmpls: [
      "Concerned about GDPR compliance for our EU data.",
      "Need granular permissions for security controls.",
      "Worried about data privacy after the recent change.",
      "Security review flagged missing audit permissions.",
    ],
  },
  {
    weight: 10,
    recent: 0.7,
    sources: ["appstore", "googleplay", "webhook", "slack"],
    plans: ["pro", "business", "enterprise", null],
    tmpls: [
      "Love the new analytics dashboard, it saves me hours every week!",
      "Fantastic support, they solved my issue in minutes. Thank you!",
      "The product is excellent and works perfectly for our team.",
      "Great onboarding experience, very smooth and fast.",
      "Amazing update — the app feels much faster now.",
    ],
  },
];

const ARR = { enterprise: [80000, 420000], business: [28000, 90000], pro: [8000, 26000] };

export function buildDataset({ now = Date.now(), total = 1600, seed = 20260723 } = {}) {
  const rng = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const totalWeight = GROUPS.reduce((s, g) => s + g.weight, 0);

  const items = [];
  for (let i = 0; i < total; i++) {
    let r = rng() * totalWeight;
    const g = GROUPS.find((grp) => (r -= grp.weight) < 0) ?? GROUPS[0];
    const isRecent = rng() < g.recent;
    let day; // 0 = oldest, 13 = today
    if (isRecent)
      day = g.spike && rng() < 0.55 ? 11 + Math.floor(rng() * 3) : 7 + Math.floor(rng() * 7);
    else day = Math.floor(rng() * 7);

    const msg = pick(g.tmpls)
      .replace("{ORD}", String(10000 + Math.floor(rng() * 89999)))
      .replace("{INV}", "INV-" + (1000 + Math.floor(rng() * 8999)))
      .replace("{VER}", "3." + (2 + Math.floor(rng() * 4)))
      .replace("{CUST}", pick(NAMES))
      .replace("{COMP}", pick(COMPS));
    const plan = pick(g.plans);
    const company = plan
      ? {
          name: pick(NAMES) + " " + pick(["GmbH", "Inc", "AG", "Ltd", "Co"]),
          plan,
          arr: Math.round(ARR[plan][0] + rng() * (ARR[plan][1] - ARR[plan][0])),
        }
      : undefined;
    const ts = new Date(now - (13 - day) * 86400000 - Math.floor(rng() * 86400000)).toISOString();
    items.push({
      id: `${pick(g.sources)}-${i}`,
      source: pick(g.sources),
      message: msg,
      day,
      ts,
      company,
      plan,
    });
  }

  // Real mock enrichment + topic clustering.
  const clusters = new Map();
  for (const it of items) {
    const e = ai.mockEnrich({
      externalId: it.id,
      source: it.source,
      message: it.message,
      company: it.company,
      plan: it.plan,
    });
    it.enrichment = e;
    let c = clusters.get(e.topic);
    if (!c) clusters.set(e.topic, (c = { title: e.topic, kind: e.category, members: [] }));
    c.members.push(it);
  }

  const LEVEL = core.LEVEL_SCORE;
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const isRecent = (it) => it.day >= 7;

  const opps = [...clusters.values()]
    .map((c) => {
      const es = c.members.map((m) => m.enrichment);
      // Cluster kind = the most common enrichment category among its members.
      const kindCounts = {};
      for (const e of es) kindCounts[e.category] = (kindCounts[e.category] ?? 0) + 1;
      const kind = Object.entries(kindCounts).sort((a, b) => b[1] - a[1])[0][0];
      c.kind = kind;
      const recent = c.members.filter(isRecent).length;
      const prior = c.members.length - recent;
      const velocity = (recent - prior) / Math.max(prior, 1);
      const segments = {};
      for (const e of es)
        segments[e.segment ?? "unknown"] = (segments[e.segment ?? "unknown"] ?? 0) + 1;
      const revenueAtRisk = c.members
        .filter(isRecent)
        .reduce((s, m) => s + (m.enrichment.revenueRisk ?? 0), 0);
      const signals = {
        frequency: c.members.length,
        trendVelocity: Math.max(-1, Math.min(1, velocity)),
        revenueAtRisk,
        severity: avg(es.map((e) => LEVEL[e.severity] ?? 0.25)),
        urgency: avg(es.map((e) => LEVEL[e.urgency] ?? 0.25)),
        confidence: avg(es.map((e) => e.confidence)),
        businessImpact: es.filter((e) => (e.revenueRisk ?? 0) > 0).length / (es.length || 1),
        segmentWeight: (segments.enterprise ?? 0) / (es.length || 1),
      };
      const { score } = core.scoreOpportunity(signals, core.DEFAULT_WEIGHTS);
      return {
        cluster: c,
        title: c.title,
        kind,
        itemCount: c.members.length,
        recent,
        prior,
        velocity,
        score,
        revenueAtRisk,
        affectedSegments: segments,
      };
    })
    .sort((a, b) => b.score - a.score);

  const recentItems = items.filter(isRecent);
  const priorItems = items.filter((i) => !isRecent(i));
  const sumRisk = (arr) => arr.reduce((s, m) => s + (m.enrichment.revenueRisk ?? 0), 0);
  const wow = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);

  const sentiment = {};
  for (const it of recentItems)
    sentiment[it.enrichment.sentiment] = (sentiment[it.enrichment.sentiment] ?? 0) + 1;

  // Most-requested features this week — powers the copilot's "what to build" answer.
  const fr = {};
  for (const it of recentItems)
    if (it.enrichment.intent === "feature_request")
      fr[it.enrichment.topic] = (fr[it.enrichment.topic] ?? 0) + 1;
  const featureThemes = Object.entries(fr)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([topic, count]) => ({ topic, count }));

  // 14-day trend (day 0..13) with sentiment split.
  const trend = Array.from({ length: 14 }, (_, d) => ({
    day: d,
    count: 0,
    negative: 0,
    neutral: 0,
    positive: 0,
  }));
  for (const it of items) {
    const b = trend[it.day];
    b.count++;
    b[it.enrichment.sentiment]++;
  }

  const recommendations = opps
    .filter((o) => o.itemCount >= 8)
    .slice(0, 6)
    .map((o) => {
      const es = o.cluster.members.map((m) => m.enrichment);
      const rootCauses = [...new Set(es.map((e) => e.rootCause).filter(Boolean))];
      const text = ai.mockRecommendation({
        clusterTitle: o.title,
        clusterKind: o.kind,
        itemCount: o.recent,
        score: o.score,
        revenueAtRisk: o.revenueAtRisk,
        trendVelocity: o.velocity,
        segments: o.affectedSegments,
        topRootCauses: rootCauses.slice(0, 3),
        sampleMessages: o.cluster.members.slice(0, 5).map((m) => m.message),
      });
      return {
        id: `rec-${o.title.replace(/\W+/g, "-")}`,
        clusterTitle: o.title,
        ...text,
        revenueRisk: o.revenueAtRisk,
        evidenceCount: o.cluster.members.length,
        status: "proposed",
      };
    });

  const alerts = opps
    .filter((o) => o.recent >= 20 && o.velocity >= 0.4)
    .slice(0, 4)
    .map((o) => ({
      id: `al-${o.title.replace(/\W+/g, "-")}`,
      title: `Emerging: "${o.title}" +${Math.round(o.velocity * 100)}% week-over-week`,
      detail: `${o.recent} reports in the last 7 days vs ${o.prior} the week before.`,
      firedAt: new Date(now).toISOString(),
    }));

  const summary = {
    totalItems: items.length,
    itemsLast7d: recentItems.length,
    itemsPrior7d: priorItems.length,
    itemsWow: wow(recentItems.length, priorItems.length),
    sentiment,
    clusterCount: clusters.size,
    revenueAtRisk: sumRisk(recentItems),
    revenueWow: wow(sumRisk(recentItems), sumRisk(priorItems)),
    featureThemes,
    trend,
    topOpportunities: opps.slice(0, 8).map((o) => ({
      title: o.title,
      kind: o.kind,
      itemCount: o.itemCount,
      recent: o.recent,
      score: o.score,
      wow: wow(o.recent, o.prior),
      revenueAtRisk: o.revenueAtRisk,
      affectedSegments: o.affectedSegments,
    })),
    topRecommendations: recommendations,
    alerts,
    recentItems: [...recentItems]
      .sort((a, b) => b.ts.localeCompare(a.ts))
      .slice(0, 10)
      .map((i) => ({
        id: i.id,
        source: i.source,
        message: i.message.slice(0, 150),
        sentiment: i.enrichment.sentiment,
        topic: i.enrichment.topic,
      })),
  };

  // Copilot corpus: a representative sample (every Nth recent item) keeps the
  // static payload small while covering every theme.
  const step = Math.ceil(recentItems.length / 260);
  const corpus = recentItems
    .filter((_, idx) => idx % step === 0)
    .map((i) => ({
      id: i.id,
      source: i.source,
      message: i.message,
      sentiment: i.enrichment.sentiment,
      topic: i.enrichment.topic,
      intent: i.enrichment.intent,
      segment: i.enrichment.segment ?? "unknown",
    }));

  return { summary, corpus };
}

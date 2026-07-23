import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  settings: jsonb("settings").$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memberships = pgTable(
  "memberships",
  {
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    role: text("role").notNull().default("viewer"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] })],
);

export const apiKeys = pgTable("api_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => organizations.id),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  scopes: text("scopes").array().notNull().default(["read", "ingest:write"]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

export const connectors = pgTable("connectors", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => organizations.id),
  type: text("type").notNull(),
  name: text("name").notNull(),
  /** Secret values encrypted at rest with ENCRYPTION_KEY (AES-256-GCM). */
  config: jsonb("config").$type<Record<string, unknown>>().default({}),
  cursor: jsonb("cursor").$type<Record<string, unknown>>(),
  status: text("status").notNull().default("active"),
  failureCount: integer("failure_count").notNull().default(0),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const connectorRuns = pgTable(
  "connector_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectorId: uuid("connector_id")
      .notNull()
      .references(() => connectors.id, { onDelete: "cascade" }),
    orgId: uuid("org_id").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    status: text("status").notNull().default("running"),
    itemsIn: integer("items_in").notNull().default(0),
    error: text("error"),
  },
  (t) => [index("connector_runs_connector_idx").on(t.connectorId, t.startedAt)],
);

export const feedbackItems = pgTable(
  "feedback_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id),
    connectorId: uuid("connector_id").references(() => connectors.id),
    externalId: text("external_id").notNull(),
    source: text("source").notNull(),
    channel: text("channel"),
    ts: timestamp("ts", { withTimezone: true }).notNull().defaultNow(),
    language: text("language"),
    customer: jsonb("customer").$type<Record<string, unknown>>(),
    company: jsonb("company").$type<Record<string, unknown>>(),
    plan: text("plan"),
    region: text("region"),
    journeyStage: text("journey_stage"),
    productVersion: text("product_version"),
    message: text("message").notNull(),
    attachments: jsonb("attachments").$type<unknown[]>(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    contentHash: text("content_hash").notNull(),
    dedupOf: uuid("dedup_of"),
    status: text("status").notNull().default("ingested"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("feedback_org_source_ext_uq").on(t.orgId, t.source, t.externalId),
    index("feedback_org_hash_idx").on(t.orgId, t.contentHash),
    index("feedback_org_ts_idx").on(t.orgId, t.ts),
  ],
);

export const enrichments = pgTable("enrichments", {
  itemId: uuid("item_id")
    .primaryKey()
    .references(() => feedbackItems.id, { onDelete: "cascade" }),
  orgId: uuid("org_id").notNull(),
  intent: text("intent").notNull(),
  sentiment: text("sentiment").notNull(),
  emotion: text("emotion").notNull(),
  urgency: text("urgency").notNull(),
  topic: text("topic").notNull(),
  feature: text("feature"),
  journeyStage: text("journey_stage"),
  segment: text("segment"),
  severity: text("severity").notNull(),
  rootCause: text("root_cause"),
  competitorMention: text("competitor_mention"),
  productArea: text("product_area"),
  category: text("category").notNull(),
  businessImpact: text("business_impact"),
  revenueRisk: doublePrecision("revenue_risk"),
  suggestedLabels: text("suggested_labels").array(),
  confidence: real("confidence").notNull(),
  rationale: jsonb("rationale").$type<Record<string, string>>().default({}),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  enrichedAt: timestamp("enriched_at", { withTimezone: true }).notNull().defaultNow(),
});

export const embeddings = pgTable(
  "embeddings",
  {
    itemId: uuid("item_id")
      .primaryKey()
      .references(() => feedbackItems.id, { onDelete: "cascade" }),
    orgId: uuid("org_id").notNull(),
    vec: vector("vec", { dimensions: 768 }).notNull(),
    model: text("model").notNull(),
  },
  (t) => [index("embeddings_vec_idx").using("hnsw", t.vec.op("vector_cosine_ops"))],
);

export const clusters = pgTable(
  "clusters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id),
    title: text("title").notNull(),
    summary: text("summary"),
    kind: text("kind").notNull().default("theme"),
    status: text("status").notNull().default("active"),
    itemCount: integer("item_count").notNull().default(0),
    firstSeen: timestamp("first_seen", { withTimezone: true }).notNull().defaultNow(),
    lastSeen: timestamp("last_seen", { withTimezone: true }).notNull().defaultNow(),
    centroid: vector("centroid", { dimensions: 768 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("clusters_centroid_idx").using("hnsw", t.centroid.op("vector_cosine_ops"))],
);

export const clusterMembers = pgTable(
  "cluster_members",
  {
    clusterId: uuid("cluster_id")
      .notNull()
      .references(() => clusters.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => feedbackItems.id, { onDelete: "cascade" }),
    similarity: real("similarity"),
  },
  (t) => [primaryKey({ columns: [t.clusterId, t.itemId] })],
);

export const scoringConfigs = pgTable("scoring_configs", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => organizations.id),
  name: text("name").notNull(),
  weights: jsonb("weights").$type<Record<string, number>>().notNull(),
  isActive: boolean("is_active").notNull().default(true),
});

export const opportunities = pgTable(
  "opportunities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id),
    clusterId: uuid("cluster_id")
      .notNull()
      .references(() => clusters.id, { onDelete: "cascade" }),
    score: doublePrecision("score").notNull(),
    scoreBreakdown: jsonb("score_breakdown").$type<Record<string, unknown>>(),
    revenueAtRisk: doublePrecision("revenue_at_risk").notNull().default(0),
    affectedSegments: jsonb("affected_segments").$type<Record<string, number>>(),
    status: text("status").notNull().default("open"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("opportunities_cluster_uq").on(t.clusterId)],
);

export const recommendations = pgTable(
  "recommendations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    clusterId: uuid("cluster_id").notNull(),
    problem: text("problem").notNull(),
    rootCause: text("root_cause"),
    affected: text("affected"),
    revenueRisk: doublePrecision("revenue_risk").notNull().default(0),
    recommendation: text("recommendation").notNull(),
    expectedImpact: text("expected_impact"),
    confidence: real("confidence").notNull(),
    /** Grounding contract: every recommendation links to the feedback items behind it. */
    evidenceItemIds: uuid("evidence_item_ids").array().notNull(),
    status: text("status").notNull().default("proposed"),
    externalRefs: jsonb("external_refs").$type<Record<string, string>>().default({}),
    model: text("model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("recommendations_opportunity_uq").on(t.opportunityId)],
);

export const alerts = pgTable(
  "alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id),
    kind: text("kind").notNull(),
    clusterId: uuid("cluster_id"),
    title: text("title").notNull(),
    detail: text("detail"),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    firedAt: timestamp("fired_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index("alerts_org_fired_idx").on(t.orgId, t.firedAt)],
);

export const digests = pgTable("digests", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => organizations.id),
  kind: text("kind").notNull().default("weekly"),
  content: jsonb("content").$type<Record<string, unknown>>().notNull(),
  markdown: text("markdown").notNull(),
  channels: text("channels").array().notNull().default([]),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Every LLM call: powers the cost dashboard and per-org daily budget enforcement. */
export const llmCalls = pgTable(
  "llm_calls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id").notNull(),
    kind: text("kind").notNull(), // enrich | recommend | copilot
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    costUsd: doublePrecision("cost_usd").notNull().default(0),
    latencyMs: integer("latency_ms"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("llm_calls_org_created_idx").on(t.orgId, t.createdAt)],
);

/** Append-only audit trail for admin / config / export actions. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id").notNull(),
    actor: text("actor"),
    action: text("action").notNull(),
    target: text("target"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_log_org_at_idx").on(t.orgId, t.at)],
);

/** Per-org feature flags (config-driven behavior). */
export const featureFlags = pgTable(
  "feature_flags",
  {
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id),
    flag: text("flag").notNull(),
    enabled: boolean("enabled").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.flag] })],
);

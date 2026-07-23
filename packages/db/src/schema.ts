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

export const connectors = pgTable("connectors", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => organizations.id),
  type: text("type").notNull(),
  name: text("name").notNull(),
  config: jsonb("config").$type<Record<string, unknown>>().default({}),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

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

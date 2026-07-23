import { describe, expect, it } from "vitest";
import { NormalizedFeedbackSchema } from "@acip/core";
import { registry } from "./sdk";
import { webhookConnector } from "./webhook";
import { zendeskConnector } from "./zendesk";
import { intercomConnector } from "./intercom";
import { slackConnector } from "./slack";
import { appStoreConnector } from "./appstore";
import { googlePlayConnector } from "./googleplay";
import { redditConnector } from "./reddit";
import { discordConnector } from "./discord";
import { typeformConnector } from "./typeform";

/** Recorded fixture payloads, shaped like each platform's real API responses. */
const FIXTURES = {
  zendesk: {
    id: 35436,
    subject: "Checkout broken",
    description: "PayPal times out at checkout since the last release.",
    created_at: "2026-07-20T09:30:00Z",
    status: "open",
    priority: "high",
    via: { channel: "email" },
    requester_id: 20978392,
    organization_id: 509974,
  },
  intercom: {
    id: "147",
    created_at: 1753000000,
    updated_at: 1753000500,
    source: {
      subject: "Billing question",
      body: "<p>We were charged twice this month, please refund.</p>",
      author: { name: "Kim Larsen", email: "kim@example.com" },
    },
  },
  slackEvent: {
    type: "event_callback",
    event: {
      type: "message",
      text: "Customer says onboarding is confusing at the workspace step",
      user: "U061F7AUR",
      ts: "1753100000.001500",
      channel: "C123ABC456",
    },
  },
  appstore: {
    id: { label: "1234567890" },
    title: { label: "Needs dark mode" },
    content: { label: "Great app but please add dark mode, my eyes hurt at night." },
    "im:rating": { label: "4" },
    "im:version": { label: "3.4.0" },
    author: { name: { label: "reviewer42" } },
    updated: { label: "2026-07-19T12:00:00-07:00" },
  },
  googleplay: {
    reviewId: "gp-abc123",
    authorName: "Play User",
    comments: [
      {
        userComment: {
          text: "App crashes when opening the reports tab after update.",
          starRating: 1,
          appVersionName: "3.4.0",
          lastModified: { seconds: "1753000000" },
        },
      },
    ],
  },
  reddit: {
    name: "t3_1abcde",
    title: "CSV export missing",
    selftext: "Really need the ability to export reports to CSV for board meetings.",
    author: "data_pm",
    created_utc: 1753000000,
    permalink: "/r/saas/comments/1abcde/csv_export_missing/",
  },
  discord: {
    id: "1100000000000000000",
    content: "The new pricing is way too expensive, considering switching to Flowmate.",
    timestamp: "2026-07-21T10:00:00.000000+00:00",
    channel_id: "9990001112223334445",
    author: { id: "42", username: "grumpy_dev", bot: false },
  },
  typeform: {
    event_id: "01HTYPEFORM",
    form_response: {
      token: "tf-token-1",
      submitted_at: "2026-07-21T14:00:00Z",
      definition: { title: "NPS Survey" },
      answers: [
        { type: "email", email: "anna@example.com" },
        { type: "text", text: "Love the product, but reports load slowly." },
        { type: "number", number: 8 },
      ],
    },
  },
  webhook: {
    id: "wh-1",
    source: "website-chat",
    message: "How do I invite teammates? The button seems hidden.",
    company: { name: "Acme", plan: "pro", arr: 15000 },
  },
};

describe("connector registry", () => {
  it("registers all nine connectors", () => {
    for (const type of [
      "webhook",
      "zendesk",
      "intercom",
      "slack",
      "appstore",
      "googleplay",
      "reddit",
      "discord",
      "typeform",
    ]) {
      expect(registry.has(type), `missing connector: ${type}`).toBe(true);
    }
  });
});

describe("normalize() contract", () => {
  const pollCases = [
    { connector: zendeskConnector, payload: FIXTURES.zendesk, externalId: "35436" },
    { connector: intercomConnector, payload: FIXTURES.intercom, externalId: "147" },
    { connector: appStoreConnector, payload: FIXTURES.appstore, externalId: "1234567890" },
    { connector: googlePlayConnector, payload: FIXTURES.googleplay, externalId: "gp-abc123" },
    { connector: redditConnector, payload: FIXTURES.reddit, externalId: "t3_1abcde" },
    { connector: discordConnector, payload: FIXTURES.discord, externalId: "1100000000000000000" },
  ];

  for (const { connector, payload, externalId } of pollCases) {
    it(`${connector.meta.type} maps a fixture to the common schema`, () => {
      const normalized = connector.normalize({ externalId, payload });
      const parsed = NormalizedFeedbackSchema.parse(normalized);
      expect(parsed.message.length).toBeGreaterThan(10);
      expect(parsed.source).toBe(
        connector.meta.type === "appstore" ? "appstore" : connector.meta.type,
      );
    });
  }

  it("slack parses event webhooks and drops bot/subtype messages", () => {
    const items = slackConnector.parseWebhook!(FIXTURES.slackEvent);
    expect(items).toHaveLength(1);
    const parsed = NormalizedFeedbackSchema.parse(slackConnector.normalize(items[0]));
    expect(parsed.source).toBe("slack");
    expect(parsed.message).toContain("onboarding");
    expect(
      slackConnector.parseWebhook!({
        type: "event_callback",
        event: { type: "message", bot_id: "B1", text: "bot noise", ts: "1.2" },
      }),
    ).toHaveLength(0);
  });

  it("typeform flattens answers into a message and extracts the email", () => {
    const items = typeformConnector.parseWebhook!(FIXTURES.typeform);
    expect(items).toHaveLength(1);
    const parsed = NormalizedFeedbackSchema.parse(typeformConnector.normalize(items[0]));
    expect(parsed.customer?.email).toBe("anna@example.com");
    expect(parsed.message).toContain("reports load slowly");
  });

  it("generic webhook maps aliased fields", () => {
    const items = webhookConnector.parseWebhook!(FIXTURES.webhook);
    expect(items).toHaveLength(1);
    const parsed = NormalizedFeedbackSchema.parse(webhookConnector.normalize(items[0]));
    expect(parsed.source).toBe("website-chat");
    expect(parsed.company?.arr).toBe(15000);
  });

  it("every connector validates its config shape", () => {
    expect(zendeskConnector.validateConfig({}).ok).toBe(false);
    expect(
      zendeskConnector.validateConfig({ subdomain: "acme", email: "a@b.co", apiToken: "t" }).ok,
    ).toBe(true);
    expect(slackConnector.validateConfig({ botToken: "x", channelId: "C1" }).ok).toBe(true);
    expect(discordConnector.validateConfig({ botToken: "x" }).ok).toBe(false);
  });
});

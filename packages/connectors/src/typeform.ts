import { z } from "zod";
import type { NormalizedFeedback } from "@acip/core";
import { registerConnector, type Connector, type RawItem } from "./sdk";

const Answer = z
  .object({
    type: z.string(),
    text: z.string().optional(),
    email: z.string().optional(),
    number: z.number().optional(),
    boolean: z.boolean().optional(),
    choice: z.object({ label: z.string().optional() }).optional(),
    choices: z.object({ labels: z.array(z.string()).optional() }).optional(),
  })
  .passthrough();

const WebhookPayload = z
  .object({
    event_id: z.string(),
    form_response: z.object({
      token: z.string(),
      submitted_at: z.string().optional(),
      definition: z.object({ title: z.string().optional() }).optional(),
      answers: z.array(Answer).default([]),
    }),
  })
  .passthrough();

function answerText(a: z.infer<typeof Answer>): string | undefined {
  return (
    a.text ??
    a.email ??
    a.choice?.label ??
    a.choices?.labels?.join(", ") ??
    (a.number !== undefined ? String(a.number) : undefined) ??
    (a.boolean !== undefined ? String(a.boolean) : undefined)
  );
}

/** Typeform responses via the standard Typeform webhook. */
export const typeformConnector: Connector = {
  meta: { type: "typeform", displayName: "Typeform", auth: "webhook" },

  validateConfig() {
    return { ok: true };
  },

  parseWebhook(body: unknown): RawItem[] {
    const parsed = WebhookPayload.safeParse(body);
    if (!parsed.success) return [];
    const fr = parsed.data.form_response;
    return [{ externalId: fr.token, payload: parsed.data, ts: fr.submitted_at }];
  },

  normalize(raw: RawItem): NormalizedFeedback {
    const p = WebhookPayload.parse(raw.payload);
    const fr = p.form_response;
    const email = fr.answers.map((a) => a.email).find(Boolean);
    const text = fr.answers.map(answerText).filter(Boolean).join("\n");
    return {
      externalId: raw.externalId,
      source: "typeform",
      channel: fr.definition?.title ?? "form",
      ts: raw.ts,
      customer: email ? { email } : undefined,
      message: text,
    };
  },
};

registerConnector(typeformConnector);

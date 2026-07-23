import type { NormalizedFeedback } from "@acip/core";

/** Raw item as produced by a source, before normalization. */
export interface RawItem {
  externalId: string;
  payload: unknown;
  ts?: string;
}

export interface ConnectorContext {
  config: Record<string, unknown>;
}

export interface PollResult {
  items: RawItem[];
  nextCursor?: unknown;
}

/**
 * The full connector contract. A new platform integration is ONE module
 * implementing this interface plus a registerConnector() call.
 *
 * - Push-based sources implement parseWebhook.
 * - Pull-based sources implement poll (with cursor) and optionally backfill.
 * - normalize maps a RawItem into the platform-wide common schema.
 */
export interface Connector {
  meta: {
    type: string;
    displayName: string;
    auth: "none" | "apikey" | "oauth2" | "webhook";
    /** Default sync cadence for pull-based sources (cron syntax). */
    schedule?: string;
  };
  validateConfig(config: unknown): { ok: boolean; errors?: string[] };
  poll?(ctx: ConnectorContext, cursor: unknown): Promise<PollResult>;
  backfill?(ctx: ConnectorContext): AsyncIterable<RawItem>;
  parseWebhook?(body: unknown, headers?: Record<string, string>): RawItem[];
  normalize(raw: RawItem): NormalizedFeedback;
}

export const registry = new Map<string, Connector>();

export function registerConnector(connector: Connector): void {
  registry.set(connector.meta.type, connector);
}

export function getConnector(type: string): Connector | undefined {
  return registry.get(type);
}

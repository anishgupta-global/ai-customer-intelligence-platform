import { NextResponse } from "next/server";
import { apiFetch } from "../../lib/api";

/** Browser → this proxy → API (adds the server-side key). Keeps the key off the client. */
export async function POST(req: Request) {
  const body = await req.text();
  const res = await apiFetch("/v1/copilot/query", { method: "POST", body });
  const data = await res.json().catch(() => ({ answer: "API error", citations: [] }));
  return NextResponse.json(data, { status: res.status });
}

import { NextResponse } from "next/server";
import { apiFetch } from "../../../lib/api";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.text();
  const res = await apiFetch(`/v1/recommendations/${id}`, { method: "PATCH", body });
  const data = await res.json().catch(() => ({ error: "API error" }));
  return NextResponse.json(data, { status: res.status });
}

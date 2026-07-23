const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Server-side fetch to the API. The API key stays on the server, never the browser. */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("content-type", "application/json");
  if (process.env.API_KEY) headers.set("x-api-key", process.env.API_KEY);
  return fetch(`${API_URL}${path}`, { ...init, headers, cache: "no-store" });
}

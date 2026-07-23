export const dynamic = "force-dynamic";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface Summary {
  totalItems: number;
  itemsLast7d: number;
  sentiment: Record<string, number>;
  clusterCount: number;
  revenueAtRisk: number;
  topOpportunities: {
    title: string;
    kind: string;
    itemCount: number;
    score: number;
    revenueAtRisk: number;
    affectedSegments: Record<string, number> | null;
  }[];
}

async function getSummary(): Promise<Summary | null> {
  try {
    const headers: Record<string, string> = {};
    if (process.env.API_KEY) headers["x-api-key"] = process.env.API_KEY;
    const res = await fetch(`${API_URL}/v1/dashboard/summary`, { cache: "no-store", headers });
    if (!res.ok) return null;
    return (await res.json()) as Summary;
  } catch {
    return null;
  }
}

const money = (v: number) =>
  v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${Math.round(v)}`;

export default async function Dashboard() {
  const summary = await getSummary();

  return (
    <main>
      <h1>Customer Intelligence</h1>
      <p className="sub">Autonomous feedback analysis — live view</p>

      {!summary ? (
        <div className="empty">
          <p>
            API not reachable at <code>{API_URL}</code>.
          </p>
          <p style={{ marginTop: 8 }}>
            Start the stack with <code>docker compose up -d</code>, <code>pnpm db:push</code>,{" "}
            <code>pnpm dev</code>, then seed demo data with <code>pnpm demo</code>.
          </p>
        </div>
      ) : (
        <>
          <div className="tiles">
            <div className="tile">
              <div className="label">Feedback items</div>
              <div className="value">{summary.totalItems}</div>
            </div>
            <div className="tile">
              <div className="label">Last 7 days</div>
              <div className="value">{summary.itemsLast7d}</div>
            </div>
            <div className="tile">
              <div className="label">Themes</div>
              <div className="value">{summary.clusterCount}</div>
            </div>
            <div className="tile">
              <div className="label">Revenue at risk</div>
              <div className="value neg">{money(summary.revenueAtRisk)}</div>
            </div>
          </div>

          <h2>Sentiment</h2>
          <div className="tiles">
            {(["positive", "neutral", "negative"] as const).map((s) => (
              <div className="tile" key={s}>
                <div className="label">{s}</div>
                <div className={`value ${s === "positive" ? "pos" : s === "negative" ? "neg" : "neu"}`}>
                  {summary.sentiment[s] ?? 0}
                </div>
              </div>
            ))}
          </div>

          <h2>Top opportunities</h2>
          {summary.topOpportunities.length === 0 ? (
            <div className="empty">
              No opportunities yet — ingest feedback via <code>pnpm demo</code> or POST to{" "}
              <code>/v1/ingest/webhook/webhook</code>.
            </div>
          ) : (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Theme</th>
                    <th>Kind</th>
                    <th>Items</th>
                    <th>Score</th>
                    <th>Revenue at risk</th>
                    <th>Segments</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.topOpportunities.map((o, i) => (
                    <tr key={`${o.title}-${i}`}>
                      <td>{i + 1}</td>
                      <td>{o.title}</td>
                      <td>{o.kind}</td>
                      <td>{o.itemCount}</td>
                      <td className="score">{o.score}</td>
                      <td className={o.revenueAtRisk > 0 ? "neg" : ""}>{money(o.revenueAtRisk)}</td>
                      <td>
                        {o.affectedSegments
                          ? Object.entries(o.affectedSegments)
                              .map(([k, v]) => `${k}:${v}`)
                              .join(" · ")
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </main>
  );
}

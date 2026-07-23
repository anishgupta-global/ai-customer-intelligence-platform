import { Copilot } from "./copilot";
import { RecommendationActions } from "./recommendation-actions";
import { ThemeToggle } from "./theme-toggle";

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
  topRecommendations: {
    id: string;
    problem: string;
    recommendation: string;
    confidence: number;
    revenueRisk: number;
    status: string;
    evidenceCount: number;
  }[];
  alerts: { id: string; title: string; detail: string | null; firedAt: string }[];
  recentItems: {
    id: string;
    source: string;
    message: string;
    ts: string;
    sentiment: string | null;
    topic: string | null;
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

const money = (v: number) => (v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${Math.round(v)}`);
const sentimentClass = (s: string | null) =>
  s === "positive" ? "pos" : s === "negative" ? "neg" : "neu";

export default async function Dashboard() {
  const summary = await getSummary();

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden="true">
            ai
          </span>
          Customer Intelligence <small>· Demo Org</small>
        </div>
        <div className="topbar-right">
          <span className="conn">
            <span className="dot" aria-hidden="true" /> 4 connectors syncing
          </span>
          <ThemeToggle />
        </div>
      </header>
      <main>
        <p className="eyebrow">Workspace overview</p>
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
              {(["positive", "neutral", "negative"] as const).map((s) => (
                <div className="tile" key={s}>
                  <div className="label">{s}</div>
                  <div className={`value ${sentimentClass(s)}`}>{summary.sentiment[s] ?? 0}</div>
                </div>
              ))}
            </div>

            <h2>Ask the PM Copilot</h2>
            <Copilot />

            {summary.alerts.length > 0 && (
              <>
                <h2>🚨 Alerts</h2>
                <div className="tablewrap">
                  <table>
                    <tbody>
                      {summary.alerts.map((a) => (
                        <tr key={a.id}>
                          <td className="neg">{a.title}</td>
                          <td>{a.detail}</td>
                          <td>{new Date(a.firedAt).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <h2>Recommendations</h2>
            {summary.topRecommendations.length === 0 ? (
              <div className="empty">
                No recommendations yet — they are generated automatically once themes accumulate
                enough evidence (or trigger via <code>POST /v1/admin/jobs/recommend</code>).
              </div>
            ) : (
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>Problem</th>
                      <th>Recommendation</th>
                      <th>Risk</th>
                      <th>Confidence</th>
                      <th>Evidence</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.topRecommendations.map((r) => (
                      <tr key={r.id}>
                        <td style={{ whiteSpace: "normal", minWidth: 220 }}>{r.problem}</td>
                        <td style={{ whiteSpace: "normal", minWidth: 220 }}>{r.recommendation}</td>
                        <td className={r.revenueRisk > 0 ? "neg" : ""}>{money(r.revenueRisk)}</td>
                        <td className="score">{Math.round(r.confidence * 100)}%</td>
                        <td>{r.evidenceCount} items</td>
                        <td>
                          <RecommendationActions id={r.id} status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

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
                        <td className={o.revenueAtRisk > 0 ? "neg" : ""}>
                          {money(o.revenueAtRisk)}
                        </td>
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

            <h2>Latest feedback</h2>
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Source</th>
                    <th>Message</th>
                    <th>Topic</th>
                    <th>Sentiment</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.recentItems.map((i) => (
                    <tr key={i.id}>
                      <td>{i.source}</td>
                      <td style={{ whiteSpace: "normal", minWidth: 320 }}>{i.message}</td>
                      <td>{i.topic ?? "—"}</td>
                      <td>
                        <span className={`sent ${i.sentiment ?? "neutral"}`}>
                          {i.sentiment ?? "pending"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </>
  );
}

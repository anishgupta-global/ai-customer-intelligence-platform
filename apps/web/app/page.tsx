import { Copilot } from "./copilot";
import { RecommendationActions } from "./recommendation-actions";
import { ThemeToggle } from "./theme-toggle";

export const dynamic = "force-dynamic";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface TrendDay {
  day: number;
  count: number;
  negative: number;
  neutral: number;
  positive: number;
}
interface Summary {
  totalItems: number;
  itemsLast7d: number;
  itemsWow: number | null;
  sentiment: Record<string, number>;
  clusterCount: number;
  revenueAtRisk: number;
  revenueWow: number | null;
  trend: TrendDay[];
  topOpportunities: {
    title: string;
    kind: string;
    itemCount: number;
    recent?: number;
    wow?: number | null;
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
  alerts: { id: string; title: string; detail: string | null }[];
  recentItems: {
    id: string;
    source: string;
    message: string;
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

const nf = new Intl.NumberFormat("en-US");
const money = (v: number) =>
  v >= 1e6
    ? `$${(v / 1e6).toFixed(1)}M`
    : v >= 1000
      ? `$${Math.round(v / 1000)}k`
      : `$${Math.round(v)}`;
const kindPill = (k: string) =>
  k === "bug"
    ? "bug"
    : k === "pricing"
      ? "pricing"
      : k === "feature_request"
        ? "feature"
        : k === "praise"
          ? "praise"
          : "ux";

function TrendChart({
  trend,
  sentiment,
}: {
  trend: TrendDay[];
  sentiment: Record<string, number>;
}) {
  const W = 1120;
  const H = 180;
  const pad = 24;
  const top = 14;
  const base = H - 26;
  const max = Math.max(1, ...trend.map((d) => d.count));
  const cw = (W - pad * 2) / trend.length;
  const bw = Math.min(30, cw * 0.62);
  const segs: [keyof TrendDay, string][] = [
    ["positive", "var(--ok-fg)"],
    ["neutral", "var(--neu-fg)"],
    ["negative", "var(--bad-fg)"],
  ];
  const divX = pad + cw * 7;
  return (
    <div className="card">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label="14-day feedback volume by sentiment"
      >
        {[0, 0.5, 1].map((f) => {
          const gy = top + (base - top) * (1 - f);
          return (
            <g key={f}>
              <line x1={pad} y1={gy} x2={W - pad} y2={gy} stroke="var(--border-faint)" />
              <text x={pad - 6} y={gy + 3} textAnchor="end" fontSize="10" fill="var(--muted)">
                {Math.round(max * f)}
              </text>
            </g>
          );
        })}
        {trend.map((d, i) => {
          const cx = pad + cw * i + cw / 2;
          let yy = base;
          return (
            <g key={i}>
              {segs.map(([k, c]) => {
                const h = (base - top) * ((d[k] as number) / max);
                if (h <= 0) return null;
                yy -= h;
                return (
                  <rect
                    key={k}
                    x={cx - bw / 2}
                    y={yy}
                    width={bw}
                    height={h}
                    fill={c}
                    rx={k === "positive" ? 2 : 0}
                  />
                );
              })}
            </g>
          );
        })}
        <line
          x1={divX}
          y1={top}
          x2={divX}
          y2={base}
          stroke="var(--border-medium)"
          strokeDasharray="3 3"
        />
        <text x={divX + 6} y={top + 10} fontSize="10" fill="var(--muted)">
          last 7 days →
        </text>
        <text x={pad} y={H - 6} fontSize="10" fill="var(--muted)">
          14 days ago
        </text>
        <text x={W - pad} y={H - 6} textAnchor="end" fontSize="10" fill="var(--muted)">
          today
        </text>
      </svg>
      <div className="chart-legend">
        <span>
          <span className="swatch" style={{ background: "var(--bad-fg)" }} />
          Negative <b>{nf.format(sentiment.negative ?? 0)}</b>
        </span>
        <span>
          <span className="swatch" style={{ background: "var(--neu-fg)" }} />
          Neutral <b>{nf.format(sentiment.neutral ?? 0)}</b>
        </span>
        <span>
          <span className="swatch" style={{ background: "var(--ok-fg)" }} />
          Positive <b>{nf.format(sentiment.positive ?? 0)}</b>
        </span>
      </div>
    </div>
  );
}

export default async function Dashboard() {
  const summary = await getSummary();

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="logo" aria-hidden="true">
              ai
            </span>
            <span className="bname">Customer Intelligence</span>
            <span className="org">Demo Org</span>
          </div>
          <div className="topbar-right">
            <span className="conn">
              <span className="dot" aria-hidden="true" /> 10 connectors syncing
            </span>
            <span className="powered">
              Powered by <b>Claude</b>
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main>
        <p className="eyebrow">Workspace overview · last 7 days</p>
        <h1>Customer Intelligence</h1>
        <p className="sub">
          Claude reads every review across 10 channels and turns it into ranked, evidence-backed
          actions — live.
        </p>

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
                <div className="label">Reviews · last 7 days</div>
                <div className="row">
                  <div className="value">{nf.format(summary.itemsLast7d)}</div>
                  {summary.itemsWow != null && (
                    <span className="delta up">▲ {summary.itemsWow}%</span>
                  )}
                </div>
                <div className="tfoot">{nf.format(summary.totalItems)} across 14 days</div>
              </div>
              <div className="tile">
                <div className="label">Active themes</div>
                <div className="row">
                  <div className="value">{summary.clusterCount}</div>
                </div>
                <div className="tfoot">auto-clustered</div>
              </div>
              <div className="tile">
                <div className="label">Revenue at risk · 7d</div>
                <div className="row">
                  <div className="value neg">{money(summary.revenueAtRisk)}</div>
                  {summary.revenueWow != null && (
                    <span className="delta bad">▲ {summary.revenueWow}%</span>
                  )}
                </div>
                <div className="tfoot">from negative + churn signals</div>
              </div>
              <div className="tile">
                <div className="label">Open recommendations</div>
                <div className="row">
                  <div className="value">{summary.topRecommendations.length}</div>
                </div>
                <div className="tfoot">grounded in evidence</div>
              </div>
            </div>

            {summary.trend?.length > 0 && (
              <>
                <div className="h2row">
                  <h2>Feedback volume &amp; sentiment</h2>
                </div>
                <TrendChart trend={summary.trend} sentiment={summary.sentiment} />
              </>
            )}

            {summary.alerts.length > 0 && (
              <>
                <h2>Emerging issues</h2>
                <div className="alerts">
                  {summary.alerts.map((a) => (
                    <div className="alert" key={a.id}>
                      <span className="adot" aria-hidden="true" />
                      <div>
                        <div className="atitle">{a.title}</div>
                        <div className="adetail">{a.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <h2>Ask Claude</h2>
            <Copilot />

            <h2>Recommendations</h2>
            {summary.topRecommendations.length === 0 ? (
              <div className="empty">No recommendations yet.</div>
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
                        <td className="wrapcell">{r.problem}</td>
                        <td className="wrapcell">{r.recommendation}</td>
                        <td className={r.revenueRisk > 0 ? "neg" : ""}>{money(r.revenueRisk)}</td>
                        <td className="score">{Math.round(r.confidence * 100)}%</td>
                        <td>{nf.format(r.evidenceCount)} items</td>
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
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Theme</th>
                    <th>Kind</th>
                    <th>Reports (7d)</th>
                    <th>WoW</th>
                    <th>Score</th>
                    <th>Revenue at risk</th>
                    <th>Segments</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.topOpportunities.map((o, i) => (
                    <tr key={`${o.title}-${i}`}>
                      <td className="rank">{i + 1}</td>
                      <td>{o.title}</td>
                      <td>
                        <span className={`pill ${kindPill(o.kind)}`}>
                          {o.kind.replace("_", " ")}
                        </span>
                      </td>
                      <td>{nf.format(o.recent ?? o.itemCount)}</td>
                      <td>{o.wow == null ? "—" : <span className="wow up">▲ {o.wow}%</span>}</td>
                      <td className="score">{o.score}</td>
                      <td className={o.revenueAtRisk > 0 ? "neg" : ""}>{money(o.revenueAtRisk)}</td>
                      <td>
                        {o.affectedSegments
                          ? Object.entries(o.affectedSegments)
                              .sort((a, b) => b[1] - a[1])
                              .slice(0, 3)
                              .map(([k, v]) => `${k}:${v}`)
                              .join(" · ")
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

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

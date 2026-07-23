/**
 * Builds a self-contained static demo (demo/index.html) for GitHub Pages from
 * demo-data.json — the real output of the seeded mock pipeline over ~1,600 items
 * across 14 days (~1,000+ in the last week). Design mirrors the portfolio
 * (anishgupta.eu): Asana-style PM workspace, coral on near-black, Inter + mono,
 * status pills, KPI deltas, a 14-day trend chart, dark-default with a light toggle.
 * Copilot + accept/dismiss run client-side.
 *
 *   node scripts/build-demo.mjs      (regenerate data first: node apps/worker/gen-demo-data.mjs)
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(join(root, "demo-data.json"), "utf8"));
mkdirSync(join(root, "demo"), { recursive: true });

const CSS = `
:root{
  --coral:#ff6b6b;--coral-hover:#ff7e7e;--coral-press:#e55a5a;--coral-tint:rgba(255,107,107,.08);--on-coral:#fff;
  --bg:#06070a;--bg-soft:#0b0f14;--bg-hover:rgba(255,255,255,.04);--topbar-bg:rgba(10,12,16,.82);--surface:#11161d;--surface-2:#161c25;
  --border-faint:rgba(255,255,255,.05);--border-soft:rgba(255,255,255,.07);--border-medium:rgba(255,255,255,.10);--border-strong:rgba(255,255,255,.16);
  --text:#f3f4f6;--text-2:#d1d5db;--muted:#9ca3af;
  --ok-bg:rgba(74,222,128,.12);--ok-fg:#4ade80;--warn-fg:#fbbf24;--bad-bg:rgba(255,107,107,.14);--bad-fg:#ff6b6b;--neu-bg:rgba(156,163,175,.12);--neu-fg:#9ca3af;
  --cat-product:#5b8def;--cat-brand:#f59e0b;--cat-ai:#a970ff;
  --r-6:6px;--r-8:8px;--r-pill:999px;
  --font-sans:'Inter',-apple-system,'Segoe UI',system-ui,sans-serif;--font-mono:'JetBrains Mono','SF Mono',Consolas,monospace;
  color-scheme:dark;
}
:root[data-theme=light]{
  color-scheme:light;
  --bg:#f9fafb;--bg-soft:#f4f5f7;--bg-hover:rgba(15,20,28,.045);--topbar-bg:rgba(255,255,255,.9);--surface:#fff;--surface-2:#fff;
  --border-faint:rgba(15,20,28,.04);--border-soft:rgba(15,20,28,.08);--border-medium:rgba(15,20,28,.14);--border-strong:rgba(15,20,28,.24);
  --text:#1f2227;--text-2:#3d4550;--muted:#6b7480;--coral:#e05252;--coral-hover:#e86666;--coral-tint:#fdeaea;
  --ok-bg:rgba(22,163,74,.12);--ok-fg:#15803d;--warn-fg:#92400e;--bad-bg:rgba(220,38,38,.12);--bad-fg:#b42318;--neu-bg:rgba(107,114,128,.14);--neu-fg:#4d5560;
  --cat-product:#3b6fd4;--cat-brand:#b45309;--cat-ai:#7c3aed;
}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--text);font-family:var(--font-sans);font-size:13px;line-height:20px;font-feature-settings:'tnum' 1;-webkit-font-smoothing:antialiased}
.banner{background:var(--surface);border-bottom:1px solid var(--border-soft);color:var(--muted);font-size:12px;text-align:center;padding:7px 16px}
.banner a{color:var(--coral);text-decoration:none}
.topbar{border-bottom:1px solid var(--border-soft);background:var(--topbar-bg);backdrop-filter:blur(10px);position:sticky;top:0;z-index:10}
.topbar-inner{max-width:1160px;margin:0 auto;width:100%;height:56px;padding:0 24px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand .logo{width:26px;height:26px;border-radius:7px;background:var(--coral);display:grid;place-items:center;color:var(--on-coral);font-weight:700;font-size:12px;flex-shrink:0}
.brand .bname{font-weight:600;font-size:14px;letter-spacing:-.01em;color:var(--text);white-space:nowrap}
.brand .org{font-size:12px;font-weight:500;color:var(--text-2);border:1px solid var(--border-soft);border-radius:var(--r-pill);padding:3px 10px;white-space:nowrap}
.topbar-right{display:flex;align-items:center;gap:14px}
.conn{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:12px;white-space:nowrap}
.powered{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:500;color:var(--text-2);border:1px solid var(--border-soft);border-radius:var(--r-pill);padding:3px 10px;white-space:nowrap}
.powered b{color:var(--coral);font-weight:600}
.dot{position:relative;width:8px;height:8px;border-radius:var(--r-pill);background:var(--ok-fg);flex-shrink:0}
.dot::after{content:"";position:absolute;inset:-3px;border-radius:inherit;border:2px solid var(--ok-fg);animation:ping 1.9s cubic-bezier(0,0,.2,1) infinite}
@keyframes ping{0%{transform:scale(.7);opacity:.55}80%,100%{transform:scale(2.1);opacity:0}}
@media (prefers-reduced-motion:reduce){.dot::after{animation:none;display:none}}
.theme-toggle{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border-medium);background:var(--surface);color:var(--text-2);border-radius:var(--r-6);height:32px;padding:0 12px;font-family:inherit;font-size:12px;font-weight:500;cursor:pointer}
.theme-toggle:hover{background:var(--bg-soft);border-color:var(--border-strong)}
@media (max-width:640px){.brand .org,.powered,.conn{display:none}}
main{max-width:1160px;margin:0 auto;padding:28px 24px 80px}
.eyebrow{font-size:10px;line-height:14px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--coral);margin-bottom:6px}
h1{font-size:28px;line-height:36px;font-weight:700;letter-spacing:-.01em}
.sub{color:var(--muted);margin-bottom:24px;font-size:13px}
h2{font-size:16px;line-height:24px;font-weight:600;letter-spacing:-.01em;margin:30px 0 6px}
.h2row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:30px 0 12px}
.h2row h2{margin:0}
.h2meta{color:var(--muted);font-size:12px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}
.tile{background:var(--surface);border:1px solid var(--border-soft);border-radius:var(--r-8);padding:16px;display:flex;flex-direction:column;gap:8px;transition:border-color 120ms}
.tile:hover{border-color:var(--border-medium)}
.tile .label{font-size:11px;line-height:16px;font-weight:500;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.tile .row{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.tile .value{font-size:30px;line-height:38px;font-weight:700;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.tile .tfoot{font-size:12px;color:var(--muted)}
.delta{font-size:11px;font-weight:600;padding:2px 8px;border-radius:var(--r-pill);white-space:nowrap;font-variant-numeric:tabular-nums}
.delta.bad{background:var(--bad-bg);color:var(--bad-fg)}
.delta.up{background:var(--neu-bg);color:var(--text-2)}
.card{background:var(--surface);border:1px solid var(--border-soft);border-radius:var(--r-8);padding:18px}
.chart-legend{display:flex;gap:18px;color:var(--muted);font-size:12px;flex-wrap:wrap;margin-top:10px}
.chart-legend b{color:var(--text);font-weight:600}
.swatch{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;vertical-align:middle}
.alerts{display:flex;flex-direction:column;gap:8px}
.alert{display:flex;gap:12px;align-items:flex-start;background:var(--bad-bg);border:1px solid transparent;border-radius:var(--r-8);padding:12px 14px}
.alert .adot{width:8px;height:8px;border-radius:var(--r-pill);background:var(--bad-fg);margin-top:5px;flex-shrink:0}
.alert .atitle{font-weight:600;color:var(--bad-fg);font-size:13px}
.alert .adetail{color:var(--text-2);font-size:12px}
.tablewrap{overflow-x:auto;border:1px solid var(--border-soft);border-radius:var(--r-8);background:var(--surface)}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:11px 16px;border-bottom:1px solid var(--border-faint);white-space:nowrap;vertical-align:top}
th{color:var(--muted);font-weight:500;font-size:11px;text-transform:uppercase;letter-spacing:.04em}
tbody tr:last-child td{border-bottom:none}
tbody tr:hover{background:var(--bg-hover)}
.score{font-weight:700;font-variant-numeric:tabular-nums;font-family:var(--font-mono)}
.pos{color:var(--ok-fg)}.neg{color:var(--bad-fg)}.neu{color:var(--muted)}
.wow{font-family:var(--font-mono);font-size:12px}
.wow.up{color:var(--bad-fg)}
.wrapcell{white-space:normal;min-width:260px;color:var(--text-2)}
.rank{color:var(--muted);font-variant-numeric:tabular-nums;font-family:var(--font-mono)}
.pill{display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 10px;border:1px solid var(--border-soft);border-radius:var(--r-pill);font-size:11px;font-weight:500;white-space:nowrap;text-transform:capitalize}
.pill::before{content:"";width:7px;height:7px;border-radius:var(--r-pill);background:currentColor}
.pill.bug{border-color:transparent;background:var(--bad-bg);color:var(--bad-fg)}
.pill.pricing{border-color:transparent;background:rgba(245,158,11,.12);color:var(--cat-brand)}
.pill.feature{border-color:transparent;background:rgba(169,112,255,.12);color:var(--cat-ai)}
.pill.praise{border-color:transparent;background:var(--ok-bg);color:var(--ok-fg)}
.pill.ux{border-color:transparent;background:rgba(91,141,239,.12);color:var(--cat-product)}
.sent{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:500;padding:2px 10px;border-radius:var(--r-pill);text-transform:capitalize}
.sent::before{content:"";width:7px;height:7px;border-radius:var(--r-pill);background:currentColor}
.sent.negative{background:var(--bad-bg);color:var(--bad-fg)}
.sent.neutral{background:var(--neu-bg);color:var(--neu-fg)}
.sent.positive{background:var(--ok-bg);color:var(--ok-fg)}
.copilot{background:var(--surface);border:1px solid var(--border-soft);border-radius:var(--r-8);padding:16px}
.copilot-row{display:flex;gap:8px}
.copilot input{flex:1;background:var(--bg-soft);border:1px solid var(--border-soft);border-radius:var(--r-6);padding:9px 12px;color:var(--text);font-family:inherit;font-size:13px}
.copilot input:focus{outline:none;border-color:var(--coral)}
.btn{height:34px;padding:0 16px;border:none;border-radius:var(--r-6);font-family:inherit;font-size:13px;font-weight:500;cursor:pointer;background:var(--coral);color:var(--on-coral)}
.btn:hover{background:var(--coral-hover)}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.chip{background:transparent;border:1px solid var(--border-soft);color:var(--text-2);font-family:inherit;font-weight:500;font-size:11px;padding:5px 12px;border-radius:var(--r-pill);cursor:pointer}
.chip:hover{background:var(--bg-hover);border-color:var(--border-medium)}
.answer{margin-top:16px;border-top:1px solid var(--border-soft);padding-top:13px;font-size:13px;color:var(--text-2);white-space:pre-wrap}
.answer .cite{color:var(--coral);font-family:var(--font-mono)}
.cites{color:var(--muted);font-size:12px;margin-top:10px}
.note{color:var(--muted);font-size:12px;font-style:italic;margin-top:8px}
.actions{display:inline-flex;gap:6px}
.actions button{height:28px;padding:0 12px;font-size:12px;border:none;border-radius:var(--r-6);cursor:pointer;font-family:inherit;font-weight:500}
.actions .accept{background:var(--coral);color:var(--on-coral)}
.actions .dismiss{background:var(--surface-2);color:var(--text);border:1px solid var(--border-medium)}
.badge{color:var(--muted);font-size:12px;text-transform:capitalize}
.foot{color:var(--muted);font-size:12px;margin-top:36px;border-top:1px solid var(--border-soft);padding-top:18px}
.foot code{background:var(--bg-soft);border:1px solid var(--border-soft);border-radius:var(--r-6);padding:1px 6px;font-family:var(--font-mono)}
.foot a{color:var(--coral)}
`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AI Customer Intelligence — Live Demo</title>
<meta name="description" content="Live demo of the AI Customer Intelligence Platform dashboard analysing ~1,000+ customer reviews a week." />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
<style>${CSS}</style>
</head>
<body>
<div class="banner">Live demo · ~1,000+ reviews/week analysed by the mock pipeline · <a href="https://github.com/anishgupta-global/ai-customer-intelligence-platform">source on GitHub</a></div>
<header class="topbar">
  <div class="topbar-inner">
    <div class="brand"><span class="logo" aria-hidden="true">ai</span><span class="bname">Customer Intelligence</span><span class="org">Demo Org</span></div>
    <div class="topbar-right">
      <span class="conn"><span class="dot" aria-hidden="true"></span> 10 connectors syncing</span>
      <span class="powered">Powered by <b>Claude</b></span>
      <button class="theme-toggle" id="theme" aria-label="Toggle color theme"><span aria-hidden="true">◐</span> Dark</button>
    </div>
  </div>
</header>
<main>
  <p class="eyebrow">Workspace overview · last 7 days</p>
  <h1>Customer Intelligence</h1>
  <p class="sub">Claude reads every review across 10 channels and turns it into ranked, evidence-backed actions — live.</p>
  <div class="tiles" id="tiles"></div>
  <div class="h2row"><h2>Feedback volume &amp; sentiment</h2><span class="h2meta" id="trendmeta"></span></div>
  <div class="card"><div id="chart"></div><div class="chart-legend" id="chartlegend"></div></div>
  <h2 id="alertsHead" style="display:none">Emerging issues</h2>
  <div class="alerts" id="alerts"></div>
  <h2>Ask Claude</h2>
  <div class="copilot">
    <div class="copilot-row">
      <input id="q" placeholder="Ask Claude about your customers…" value="Why is churn increasing?" aria-label="Ask Claude about your customers" />
      <button class="btn" id="ask">Ask</button>
    </div>
    <div class="chips" id="chips"></div>
    <div id="answer"></div>
  </div>
  <div class="h2row"><h2>Recommendations</h2><span class="h2meta">grounded · evidence-linked</span></div>
  <div class="tablewrap"><table><thead><tr><th>Problem</th><th>Recommendation</th><th>Risk</th><th>Confidence</th><th>Evidence</th><th>Action</th></tr></thead><tbody id="recs"></tbody></table></div>
  <div class="h2row"><h2>Top opportunities</h2><span class="h2meta" id="oppmeta"></span></div>
  <div class="tablewrap"><table><thead><tr><th>#</th><th>Theme</th><th>Kind</th><th>Reports (7d)</th><th>WoW</th><th>Score</th><th>Revenue at risk</th><th>Segments</th></tr></thead><tbody id="opps"></tbody></table></div>
  <h2>Latest feedback</h2>
  <div class="tablewrap"><table><thead><tr><th>Source</th><th>Message</th><th>Topic</th><th>Sentiment</th></tr></thead><tbody id="feed"></tbody></table></div>
  <p class="foot">Static showcase · data is the real output of the deterministic mock pipeline (<code>@acip/ai</code> + <code>@acip/core</code>) over ~1,600 synthetic items across 14 days (~1,000+ in the last week). Design mirrors the portfolio at anishgupta.eu. The full app streams this from live connectors through Postgres+pgvector, Redis/BullMQ, and real-LLM enrichment — <code>docker compose --profile app up</code>. <a href="https://github.com/anishgupta-global/ai-customer-intelligence-platform">GitHub →</a></p>
</main>
<script>
const DATA = ${JSON.stringify(data)};
const S = DATA.summary, CORPUS = DATA.corpus;
const nf = new Intl.NumberFormat("en-US");
const money = v => v>=1e6 ? "$"+(v/1e6).toFixed(1)+"M" : v>=1000 ? "$"+Math.round(v/1000)+"k" : "$"+Math.round(v);
const kindPill = k => k==="bug"?"bug":k==="pricing"?"pricing":k==="feature_request"?"feature":k==="praise"?"praise":"ux";
const esc = s => (s||"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));

function renderTiles(){
  const iWow=S.itemsWow==null?"":\`<span class="delta up">▲ \${S.itemsWow}%</span>\`;
  const rWow=S.revenueWow==null?"":\`<span class="delta bad">▲ \${S.revenueWow}%</span>\`;
  document.getElementById("tiles").innerHTML=[
    \`<div class="tile"><div class="label">Reviews · last 7 days</div><div class="row"><div class="value">\${nf.format(S.itemsLast7d)}</div>\${iWow}</div><div class="tfoot">\${nf.format(S.totalItems)} across 14 days</div></div>\`,
    \`<div class="tile"><div class="label">Active themes</div><div class="row"><div class="value">\${S.clusterCount}</div></div><div class="tfoot">auto-clustered</div></div>\`,
    \`<div class="tile"><div class="label">Revenue at risk · 7d</div><div class="row"><div class="value neg">\${money(S.revenueAtRisk)}</div>\${rWow}</div><div class="tfoot">from negative + churn signals</div></div>\`,
    \`<div class="tile"><div class="label">Open recommendations</div><div class="row"><div class="value">\${S.topRecommendations.length}</div></div><div class="tfoot">grounded in evidence</div></div>\`,
  ].join("");
}

function renderTrend(){
  const t=S.trend, W=1120, H=180, pad=24, base=H-26, top=14;
  const max=Math.max(...t.map(d=>d.count))||1;
  const cw=(W-pad*2)/t.length, bw=Math.min(30,cw*0.62);
  const y=v=>top+(base-top)*(1-v/max);
  let bars="";
  t.forEach((d,i)=>{
    const cx=pad+cw*i+cw/2, x=cx-bw/2; let yy=base;
    [["positive","var(--ok-fg)"],["neutral","var(--neu-fg)"],["negative","var(--bad-fg)"]].forEach(([k,c])=>{
      const h=(base-top)*(d[k]/max); if(h<=0)return; yy-=h;
      bars+=\`<rect x="\${x.toFixed(1)}" y="\${yy.toFixed(1)}" width="\${bw.toFixed(1)}" height="\${h.toFixed(1)}" fill="\${c}" \${k==="positive"?'rx="2"':''}></rect>\`;
    });
  });
  const divX=pad+cw*7;
  const grid=[0,0.5,1].map(f=>{const gy=top+(base-top)*(1-f);return \`<line x1="\${pad}" y1="\${gy}" x2="\${W-pad}" y2="\${gy}" stroke="var(--border-faint)"></line><text x="\${pad-6}" y="\${gy+3}" text-anchor="end" font-size="10" fill="var(--muted)">\${Math.round(max*f)}</text>\`;}).join("");
  document.getElementById("chart").innerHTML=\`<svg viewBox="0 0 \${W} \${H}" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="14-day feedback volume by sentiment">\${grid}\${bars}<line x1="\${divX}" y1="\${top}" x2="\${divX}" y2="\${base}" stroke="var(--border-medium)" stroke-dasharray="3 3"></line><text x="\${divX+6}" y="\${top+10}" font-size="10" fill="var(--muted)">last 7 days →</text><text x="\${pad}" y="\${H-6}" font-size="10" fill="var(--muted)">14 days ago</text><text x="\${W-pad}" y="\${H-6}" text-anchor="end" font-size="10" fill="var(--muted)">today</text></svg>\`;
  document.getElementById("trendmeta").textContent=\`\${nf.format(S.totalItems)} items · peak \${max}/day\`;
  document.getElementById("chartlegend").innerHTML=\`<span><span class="swatch" style="background:var(--bad-fg)"></span>Negative <b>\${nf.format(S.sentiment.negative||0)}</b></span><span><span class="swatch" style="background:var(--neu-fg)"></span>Neutral <b>\${nf.format(S.sentiment.neutral||0)}</b></span><span><span class="swatch" style="background:var(--ok-fg)"></span>Positive <b>\${nf.format(S.sentiment.positive||0)}</b></span>\`;
}

function renderAlerts(){
  if(!S.alerts.length)return;
  document.getElementById("alertsHead").style.display="";
  document.getElementById("alerts").innerHTML=S.alerts.map(a=>\`<div class="alert"><span class="adot"></span><div><div class="atitle">\${esc(a.title)}</div><div class="adetail">\${esc(a.detail)}</div></div></div>\`).join("");
}

const recState={};
function renderRecs(){
  document.getElementById("recs").innerHTML=S.topRecommendations.map(r=>{
    const st=recState[r.id]||r.status;
    const action=st!=="proposed"?\`<span class="badge">\${st}</span>\`:\`<span class="actions"><button class="accept" data-a="\${r.id}">Accept</button><button class="dismiss" data-d="\${r.id}">Dismiss</button></span>\`;
    return \`<tr><td class="wrapcell">\${esc(r.problem)}</td><td class="wrapcell">\${esc(r.recommendation)}</td><td class="\${r.revenueRisk>0?"neg":""}">\${money(r.revenueRisk)}</td><td class="score">\${Math.round(r.confidence*100)}%</td><td>\${nf.format(r.evidenceCount)} items</td><td>\${action}</td></tr>\`;
  }).join("");
  document.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>{recState[b.dataset.a]="accepted";renderRecs();});
  document.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{recState[b.dataset.d]="dismissed";renderRecs();});
}
function renderOpps(){
  document.getElementById("oppmeta").textContent=\`\${S.clusterCount} themes ranked by weighted impact\`;
  document.getElementById("opps").innerHTML=S.topOpportunities.map((o,i)=>{
    const seg=o.affectedSegments?Object.entries(o.affectedSegments).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>k+":"+v).join(" · "):"—";
    const wow=o.wow==null?"—":\`<span class="wow up">▲ \${o.wow}%</span>\`;
    return \`<tr><td class="rank">\${i+1}</td><td>\${esc(o.title)}</td><td><span class="pill \${kindPill(o.kind)}">\${o.kind.replace("_"," ")}</span></td><td>\${nf.format(o.recent)}</td><td>\${wow}</td><td class="score">\${o.score}</td><td class="\${o.revenueAtRisk>0?"neg":""}">\${money(o.revenueAtRisk)}</td><td>\${seg}</td></tr>\`;
  }).join("");
}
function renderFeed(){
  document.getElementById("feed").innerHTML=S.recentItems.map(i=>\`<tr><td>\${i.source}</td><td class="wrapcell">\${esc(i.message)}</td><td>\${esc(i.topic||"—")}</td><td><span class="sent \${i.sentiment}">\${i.sentiment}</span></td></tr>\`).join("");
}
const STOP=new Set("the a an is are was to of for in on and or we our i you it that this my with not but".split(" "));
function copilot(q){
  const qlc=q.toLowerCase();
  const terms=(qlc.match(/[a-z]+/g)||[]).filter(t=>t.length>2&&!STOP.has(t));
  const wantFeature=/(feature|build|next|request|roadmap|improv|prioriti|wish|missing)/.test(qlc);
  const wantChurn=/(churn|cancel|leav|retention|switch|downgrade|renew)/.test(qlc);
  const wantEnterprise=/(enterprise|segment|account)/.test(qlc);
  const scored=CORPUS.map(c=>{const hay=(c.message+" "+c.topic+" "+c.intent).toLowerCase();let s=0;for(const t of terms)if(hay.includes(t))s++;if(wantFeature&&c.intent==="feature_request")s+=3;if(wantChurn&&c.intent==="churn_risk")s+=3;if(wantEnterprise&&c.segment==="enterprise")s+=1.5;return{c,s};});
  scored.sort((a,b)=>b.s-a.s);
  let hits=scored.filter(x=>x.s>0).slice(0,5).map(x=>x.c);
  if(!hits.length){const pool=wantFeature?CORPUS.filter(c=>c.intent==="feature_request"):wantChurn?CORPUS.filter(c=>c.intent==="churn_risk"):CORPUS.filter(c=>c.sentiment==="negative");hits=(pool.length?pool:CORPUS).slice(0,5);}
  const lines=[];
  if(wantFeature&&(S.featureThemes||[]).length){
    lines.push("Most-requested features this week:");
    S.featureThemes.slice(0,5).forEach(f=>lines.push(\`- \${f.topic} — \${f.count} requests\`));
  } else {
    lines.push("Top opportunities right now:");
    S.topOpportunities.slice(0,3).forEach(o=>lines.push(\`- \${o.title} (score \${o.score}, \${o.recent} reports this week, \${money(o.revenueAtRisk)} at risk)\`));
  }
  lines.push("",wantFeature?"Representative requests:":"Most relevant feedback for your question:");
  hits.forEach(c=>lines.push(\`- [\${c.id}] (\${c.source}, \${c.sentiment}) "\${c.message.slice(0,150)}"\`));
  document.getElementById("answer").innerHTML=\`<div class="answer">\${esc(lines.join("\\n")).replace(/\\[([a-z0-9-]+)\\]/gi,'<span class="cite">[$1]</span>')}</div><p class="cites">Cited \${hits.length} feedback item(s) · retrieved from \${nf.format(S.itemsLast7d)} this week.</p><p class="note">grounded retrieval preview — the deployed copilot runs on Claude with tool-calling for full reasoning.</p>\`;
}
const CHIPS=["Why is churn increasing?","What features should we build next?","Which complaints affect enterprise customers?","Summarize this week's pain points."];
document.getElementById("chips").innerHTML=CHIPS.map(c=>\`<button class="chip">\${c}</button>\`).join("");
document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{document.getElementById("q").value=b.textContent;copilot(b.textContent);});
document.getElementById("ask").onclick=()=>copilot(document.getElementById("q").value);
document.getElementById("q").addEventListener("keydown",e=>{if(e.key==="Enter")copilot(e.target.value);});
const tbtn=document.getElementById("theme");
function applyTheme(t){document.documentElement.setAttribute("data-theme",t);tbtn.innerHTML=t==="dark"?'<span aria-hidden="true">◐</span> Dark':'<span aria-hidden="true">◑</span> Light';try{localStorage.setItem("acip-theme",t)}catch(e){}}
tbtn.onclick=()=>applyTheme(document.documentElement.getAttribute("data-theme")==="light"?"dark":"light");
try{applyTheme(localStorage.getItem("acip-theme")||"dark")}catch(e){applyTheme("dark")}
renderTiles();renderTrend();renderAlerts();renderRecs();renderOpps();renderFeed();copilot(document.getElementById("q").value);
</script>
</body>
</html>`;

writeFileSync(join(root, "demo", "index.html"), html);
console.log("wrote demo/index.html (" + html.length + " bytes)");

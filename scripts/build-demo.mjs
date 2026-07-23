/**
 * Builds a self-contained static demo (demo/index.html) for GitHub Pages from
 * demo-data.json — the real output of the mock pipeline over the sample dataset.
 * Design language mirrors the portfolio (anishgupta.eu): Asana-style PM
 * workspace — coral accent on near-black, Inter + JetBrains Mono, status pills,
 * dark-default with a light toggle. Copilot + accept/dismiss run client-side.
 *
 *   node scripts/build-demo.mjs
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
  --bg:#f9fafb;--bg-soft:#f4f5f7;--bg-hover:rgba(15,20,28,.045);--topbar-bg:#fff;--surface:#fff;--surface-2:#fff;
  --border-faint:rgba(15,20,28,.04);--border-soft:rgba(15,20,28,.08);--border-medium:rgba(15,20,28,.14);--border-strong:rgba(15,20,28,.24);
  --text:#1f2227;--text-2:#3d4550;--muted:#6b7480;--coral:#e05252;--coral-tint:#fdeaea;--bad-fg:#b42318;--ok-fg:#15803d;
}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--text);font-family:var(--font-sans);font-size:13px;line-height:20px;font-feature-settings:'tnum' 1;-webkit-font-smoothing:antialiased}
.banner{background:var(--surface);border-bottom:1px solid var(--border-soft);color:var(--muted);font-size:12px;text-align:center;padding:7px 16px}
.banner a{color:var(--coral);text-decoration:none}
.topbar{display:flex;align-items:center;justify-content:space-between;height:50px;padding:0 24px;border-bottom:1px solid var(--border-soft);background:var(--topbar-bg);backdrop-filter:blur(8px);position:sticky;top:0;z-index:10}
.brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:14px;letter-spacing:-.01em}
.brand .logo{width:22px;height:22px;border-radius:var(--r-6);background:var(--coral);display:grid;place-items:center;color:var(--on-coral);font-weight:700;font-size:11px}
.brand small{color:var(--muted);font-weight:400}
.topbar-right{display:flex;align-items:center;gap:16px}
.conn{display:flex;align-items:center;gap:7px;color:var(--muted);font-size:12px}
.dot{width:8px;height:8px;border-radius:var(--r-pill);background:var(--ok-fg)}
.theme-toggle{border:1px solid var(--border-medium);background:var(--surface);color:var(--text-2);border-radius:var(--r-6);height:30px;padding:0 12px;font-family:inherit;font-size:12px;cursor:pointer}
.theme-toggle:hover{background:var(--bg-soft)}
main{max-width:1120px;margin:0 auto;padding:28px 24px 80px}
.eyebrow{font-size:10px;line-height:14px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--coral);margin-bottom:6px}
h1{font-size:28px;line-height:36px;font-weight:700;letter-spacing:-.01em}
.sub{color:var(--muted);margin-bottom:28px;font-size:13px}
h2{font-size:16px;line-height:24px;font-weight:600;letter-spacing:-.01em;margin:30px 0 12px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.tile{background:var(--surface);border:1px solid var(--border-soft);border-radius:var(--r-8);padding:16px;display:flex;flex-direction:column;gap:8px;transition:background 120ms ease-out}
.tile:hover{background:var(--bg-soft)}
.tile .label{font-size:11px;line-height:16px;font-weight:500;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.tile .value{font-size:32px;line-height:40px;font-weight:700;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.sentbar{display:flex;height:10px;border-radius:var(--r-pill);overflow:hidden;margin:4px 0 10px}
.legend{display:flex;gap:18px;color:var(--muted);font-size:12px;flex-wrap:wrap}
.legend b{color:var(--text);font-weight:600}
.swatch{display:inline-block;width:8px;height:8px;border-radius:var(--r-pill);margin-right:6px;vertical-align:middle}
.tablewrap{overflow-x:auto;border:1px solid var(--border-soft);border-radius:var(--r-8);background:var(--surface)}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:11px 16px;border-bottom:1px solid var(--border-faint);white-space:nowrap;vertical-align:top}
th{color:var(--muted);font-weight:500;font-size:11px;text-transform:uppercase;letter-spacing:.04em}
tbody tr:last-child td{border-bottom:none}
tbody tr:hover{background:var(--bg-hover)}
.score{font-weight:700;font-variant-numeric:tabular-nums;font-family:var(--font-mono)}
.pos{color:var(--ok-fg)}.neg{color:var(--bad-fg)}.neu{color:var(--muted)}
.wrapcell{white-space:normal;min-width:240px;color:var(--text-2)}
.rank{color:var(--muted);font-variant-numeric:tabular-nums;font-family:var(--font-mono)}
.pill{display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 10px;border:1px solid var(--border-soft);border-radius:var(--r-pill);font-size:11px;font-weight:500;white-space:nowrap}
.pill::before{content:"";width:7px;height:7px;border-radius:var(--r-pill);background:currentColor}
.pill.bug{border-color:transparent;background:var(--bad-bg);color:var(--bad-fg)}
.pill.pricing{border-color:transparent;background:rgba(245,158,11,.12);color:var(--cat-brand)}
.pill.ux{border-color:transparent;background:rgba(91,141,239,.12);color:var(--cat-product)}
.sent{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:500;padding:2px 10px;border-radius:var(--r-pill)}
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
<meta name="description" content="Live demo of the AI Customer Intelligence Platform dashboard, running the mock pipeline over a sample feedback dataset." />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
<style>${CSS}</style>
</head>
<body>
<div class="banner">Live demo · running the mock pipeline over a sample dataset · <a href="https://github.com/anishgupta-global/ai-customer-intelligence-platform">source on GitHub</a></div>
<header class="topbar">
  <div class="brand"><span class="logo" aria-hidden="true">ai</span> Customer Intelligence <small>· Demo Org</small></div>
  <div class="topbar-right">
    <span class="conn"><span class="dot" aria-hidden="true"></span> 4 connectors syncing</span>
    <button class="theme-toggle" id="theme" aria-label="Toggle color theme">☾ Dark</button>
  </div>
</header>
<main>
  <p class="eyebrow">Workspace overview</p>
  <h1>Customer Intelligence</h1>
  <p class="sub">Autonomous feedback analysis — live view</p>
  <div class="tiles" id="tiles"></div>
  <h2>Sentiment</h2>
  <div class="sentbar" id="sentbar" role="img" aria-label="sentiment distribution"></div>
  <div class="legend" id="legend"></div>
  <h2>Ask the PM Copilot</h2>
  <div class="copilot">
    <div class="copilot-row">
      <input id="q" placeholder="Ask about your customers…" value="Why is churn increasing?" aria-label="Ask the PM copilot" />
      <button class="btn" id="ask">Ask</button>
    </div>
    <div class="chips" id="chips"></div>
    <div id="answer"></div>
  </div>
  <h2>Recommendations</h2>
  <div class="tablewrap"><table><thead><tr><th>Problem</th><th>Recommendation</th><th>Risk</th><th>Confidence</th><th>Evidence</th><th>Action</th></tr></thead><tbody id="recs"></tbody></table></div>
  <h2>Top opportunities</h2>
  <div class="tablewrap"><table><thead><tr><th>#</th><th>Theme</th><th>Kind</th><th>Items</th><th>Score</th><th>Revenue at risk</th><th>Segments</th></tr></thead><tbody id="opps"></tbody></table></div>
  <h2>Latest feedback</h2>
  <div class="tablewrap"><table><thead><tr><th>Source</th><th>Message</th><th>Topic</th><th>Sentiment</th></tr></thead><tbody id="feed"></tbody></table></div>
  <p class="foot">Static showcase · data is the real output of the deterministic mock pipeline (<code>@acip/ai</code> + <code>@acip/core</code>) over <code>examples/sample-feedback.json</code>. Design mirrors the portfolio at anishgupta.eu. The full app adds Postgres+pgvector, Redis/BullMQ, live connectors, and real-LLM enrichment — run it with <code>docker compose --profile app up</code>. <a href="https://github.com/anishgupta-global/ai-customer-intelligence-platform">GitHub →</a></p>
</main>
<script>
const DATA = ${JSON.stringify(data)};
const S = DATA.summary, CORPUS = DATA.corpus;
const money = v => v>=1000 ? "$"+Math.round(v/1000)+"k" : "$"+Math.round(v);
const kindPill = k => k==="bug"?"bug":k==="pricing"?"pricing":"ux";
const esc = s => (s||"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
function renderTiles(){
  const t=[["Feedback items",S.totalItems],["Last 7 days",S.itemsLast7d],["Themes",S.clusterCount],["Revenue at risk",money(S.revenueAtRisk),"neg"]];
  document.getElementById("tiles").innerHTML=t.map(([l,v,c])=>\`<div class="tile"><div class="label">\${l}</div><div class="value \${c||""}">\${v}</div></div>\`).join("");
  const neg=S.sentiment.negative||0,neu=S.sentiment.neutral||0,pos=S.sentiment.positive||0,tot=neg+neu+pos||1;
  document.getElementById("sentbar").innerHTML=\`<span style="width:\${neg/tot*100}%;background:var(--bad-fg)"></span><span style="width:\${neu/tot*100}%;background:var(--neu-fg)"></span><span style="width:\${pos/tot*100}%;background:var(--ok-fg)"></span>\`;
  document.getElementById("legend").innerHTML=\`<span><span class="swatch" style="background:var(--bad-fg)"></span>Negative <b>\${neg}</b></span><span><span class="swatch" style="background:var(--neu-fg)"></span>Neutral <b>\${neu}</b></span><span><span class="swatch" style="background:var(--ok-fg)"></span>Positive <b>\${pos}</b></span>\`;
}
const recState={};
function renderRecs(){
  document.getElementById("recs").innerHTML=S.topRecommendations.map(r=>{
    const st=recState[r.id]||r.status;
    const action=st!=="proposed"?\`<span class="badge">\${st}</span>\`:\`<span class="actions"><button class="accept" data-a="\${r.id}">Accept</button><button class="dismiss" data-d="\${r.id}">Dismiss</button></span>\`;
    return \`<tr><td class="wrapcell">\${esc(r.problem)}</td><td class="wrapcell">\${esc(r.recommendation)}</td><td class="\${r.revenueRisk>0?"neg":""}">\${money(r.revenueRisk)}</td><td class="score">\${Math.round(r.confidence*100)}%</td><td>\${r.evidenceCount} items</td><td>\${action}</td></tr>\`;
  }).join("");
  document.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>{recState[b.dataset.a]="accepted";renderRecs();});
  document.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{recState[b.dataset.d]="dismissed";renderRecs();});
}
function renderOpps(){
  document.getElementById("opps").innerHTML=S.topOpportunities.map((o,i)=>{
    const seg=o.affectedSegments?Object.entries(o.affectedSegments).map(([k,v])=>k+":"+v).join(" · "):"—";
    return \`<tr><td class="rank">\${i+1}</td><td>\${esc(o.title)}</td><td><span class="pill \${kindPill(o.kind)}">\${o.kind}</span></td><td>\${o.itemCount}</td><td class="score">\${o.score}</td><td class="\${o.revenueAtRisk>0?"neg":""}">\${money(o.revenueAtRisk)}</td><td>\${seg}</td></tr>\`;
  }).join("");
}
function renderFeed(){
  document.getElementById("feed").innerHTML=S.recentItems.map(i=>\`<tr><td>\${i.source}</td><td class="wrapcell">\${esc(i.message)}</td><td>\${esc(i.topic||"—")}</td><td><span class="sent \${i.sentiment}">\${i.sentiment}</span></td></tr>\`).join("");
}
const STOP=new Set("the a an is are was to of for in on and or we our i you it that this my with not but".split(" "));
function copilot(q){
  const terms=(q.toLowerCase().match(/[a-z]+/g)||[]).filter(t=>t.length>2&&!STOP.has(t));
  const scored=CORPUS.map(c=>{const hay=(c.message+" "+c.topic+" "+c.intent).toLowerCase();let s=0;for(const t of terms)if(hay.includes(t))s++;if(c.sentiment==="negative"&&(terms.includes("churn")||terms.includes("cancel")||terms.includes("pain")))s+=0.5;return{c,s};});
  scored.sort((a,b)=>b.s-a.s);
  const hits=scored.filter(x=>x.s>0).slice(0,4).map(x=>x.c);
  const pick=hits.length?hits:CORPUS.filter(c=>c.sentiment==="negative").slice(0,4);
  const lines=["Top opportunities right now:"];
  S.topOpportunities.slice(0,3).forEach(o=>lines.push(\`- \${o.title} (score \${o.score}, \${o.itemCount} reports, \${money(o.revenueAtRisk)} at risk)\`));
  lines.push("","Most relevant feedback for your question:");
  pick.forEach(c=>lines.push(\`- [\${c.id}] (\${c.source}, \${c.sentiment}) "\${c.message.slice(0,150)}"\`));
  document.getElementById("answer").innerHTML=\`<div class="answer">\${esc(lines.join("\\n")).replace(/\\[([a-z0-9-]+)\\]/gi,'<span class="cite">[$1]</span>')}</div><p class="cites">Cited \${pick.length} feedback item(s) · grounded in real records.</p><p class="note">mock copilot: deterministic retrieval without LLM reasoning — the deployed app uses Claude tool-calling for full answers.</p>\`;
}
const CHIPS=["Why is churn increasing?","What features should we build next?","Which complaints affect enterprise customers?","Summarize this week's pain points."];
document.getElementById("chips").innerHTML=CHIPS.map(c=>\`<button class="chip">\${c}</button>\`).join("");
document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{document.getElementById("q").value=b.textContent;copilot(b.textContent);});
document.getElementById("ask").onclick=()=>copilot(document.getElementById("q").value);
document.getElementById("q").addEventListener("keydown",e=>{if(e.key==="Enter")copilot(e.target.value);});
const tbtn=document.getElementById("theme");
function applyTheme(t){document.documentElement.setAttribute("data-theme",t);tbtn.textContent=t==="dark"?"☾ Dark":"☀ Light";try{localStorage.setItem("acip-theme",t)}catch(e){}}
tbtn.onclick=()=>applyTheme(document.documentElement.getAttribute("data-theme")==="light"?"dark":"light");
try{applyTheme(localStorage.getItem("acip-theme")||"dark")}catch(e){applyTheme("dark")}
renderTiles();renderRecs();renderOpps();renderFeed();copilot(document.getElementById("q").value);
</script>
</body>
</html>`;

writeFileSync(join(root, "demo", "index.html"), html);
console.log("wrote demo/index.html (" + html.length + " bytes)");

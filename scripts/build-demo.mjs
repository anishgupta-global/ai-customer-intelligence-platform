/**
 * Builds a self-contained static demo (demo/index.html) for GitHub Pages from
 * demo-data.json — the real output of the mock pipeline over the sample dataset.
 * The dashboard UI is the shipped design; copilot + accept/dismiss run client-side.
 *
 *   node apps/worker/local-demo.mjs        (produces the data via the running API)
 *   node -e "...fetch... demo-data.json"   (captured once; committed)
 *   node scripts/build-demo.mjs            (regenerates demo/index.html)
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(join(root, "demo-data.json"), "utf8"));
mkdirSync(join(root, "demo"), { recursive: true });

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AI Customer Intelligence — Live Demo</title>
<meta name="description" content="Live demo of the AI Customer Intelligence Platform dashboard, running the mock pipeline over a sample feedback dataset." />
<style>
  :root{--bg:#0b1220;--panel:#111a2e;--panel-2:#0d1526;--border:#1f2a44;--text:#e5e9f2;--muted:#8a94ab;--accent:#5b9dff;--pos:#3ecf8e;--neg:#ff6b6b;--neu:#b8c1d4;--font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:var(--bg);color:var(--text);font-family:var(--font);line-height:1.5}
  .topbar{display:flex;align-items:center;justify-content:space-between;padding:14px 24px;border-bottom:1px solid var(--border);background:var(--panel-2);position:sticky;top:0;z-index:5}
  .brand{display:flex;align-items:center;gap:10px;font-weight:650;font-size:.95rem;letter-spacing:-.01em}
  .brand .logo{width:22px;height:22px;border-radius:6px;background:linear-gradient(135deg,#5b9dff,#3ecf8e)}
  .brand small{color:var(--muted);font-weight:400}
  .banner{background:#10192e;border-bottom:1px solid var(--border);color:var(--muted);font-size:.8rem;text-align:center;padding:7px 16px}
  .banner a{color:var(--accent)}
  .conn{display:flex;align-items:center;gap:7px;color:var(--muted);font-size:.8rem}
  .dot{width:8px;height:8px;border-radius:50%;background:var(--pos);box-shadow:0 0 0 3px rgba(62,207,142,.15)}
  main{max-width:1080px;margin:0 auto;padding:32px 24px 80px}
  h1{font-size:1.5rem;letter-spacing:-.02em;margin-bottom:3px}
  .sub{color:var(--muted);margin-bottom:28px;font-size:.9rem}
  h2{font-size:1.05rem;font-weight:600;margin:30px 0 12px;letter-spacing:-.01em}
  .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}
  .tile{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:15px 18px}
  .tile .label{color:var(--muted);font-size:.72rem;text-transform:uppercase;letter-spacing:.06em}
  .tile .value{font-size:1.7rem;font-weight:650;margin-top:5px;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
  .sentbar{display:flex;height:12px;border-radius:6px;overflow:hidden;margin:4px 0 8px;border:1px solid var(--border)}
  .legend{display:flex;gap:18px;color:var(--muted);font-size:.8rem;flex-wrap:wrap}
  .legend b{color:var(--text);font-weight:600}
  .swatch{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;vertical-align:middle}
  .tablewrap{overflow-x:auto;border:1px solid var(--border);border-radius:12px}
  table{width:100%;border-collapse:collapse;background:var(--panel);font-size:.88rem}
  th,td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--border);white-space:nowrap;vertical-align:top}
  th{color:var(--muted);font-weight:500;font-size:.72rem;text-transform:uppercase;letter-spacing:.06em}
  tr:last-child td{border-bottom:none}
  .score{color:var(--accent);font-weight:650;font-variant-numeric:tabular-nums}
  .pos{color:var(--pos)}.neg{color:var(--neg)}.neu{color:var(--neu)}
  .wrapcell{white-space:normal;min-width:240px}
  .pill{display:inline-block;font-size:.72rem;padding:2px 9px;border-radius:999px;border:1px solid var(--border);color:var(--muted)}
  .pill.bug{color:#ffb4a2;border-color:#4a2a2a;background:#241417}
  .pill.pricing{color:#ffd88a;border-color:#4a3d1f;background:#221c10}
  .pill.ux{color:#a9c7ff;border-color:#24365e;background:#10192e}
  .sent{font-size:.72rem;padding:2px 9px;border-radius:999px}
  .sent.negative{color:#ffb1b1;background:#2a1417}
  .sent.neutral{color:#cfd6e6;background:#1a2133}
  .sent.positive{color:#a7ecca;background:#0f2820}
  .rank{color:var(--muted);font-variant-numeric:tabular-nums}
  .copilot{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:16px}
  .copilot-row{display:flex;gap:8px}
  .copilot input{flex:1;background:var(--panel-2);border:1px solid var(--border);border-radius:8px;padding:10px 12px;color:var(--text);font-size:.92rem;font-family:var(--font)}
  .btn{border:none;border-radius:8px;padding:10px 16px;font-weight:600;cursor:pointer;font-family:var(--font);font-size:.9rem;background:var(--accent);color:#05122b}
  .chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
  .chip{background:#16213a;color:var(--muted);font-weight:500;font-size:.8rem;padding:6px 12px;border-radius:8px;border:none;cursor:pointer}
  .answer{margin-top:16px;border-top:1px solid var(--border);padding-top:13px;font-size:.9rem;white-space:pre-wrap}
  .answer .cite{color:var(--accent)}
  .cites{color:var(--muted);font-size:.78rem;margin-top:10px}
  .note{color:var(--muted);font-size:.78rem;font-style:italic;margin-top:8px}
  .actions{display:inline-flex;gap:6px}
  .actions button{padding:5px 12px;font-size:.8rem;border:none;border-radius:7px;cursor:pointer;font-family:var(--font);font-weight:600}
  .actions .accept{background:var(--accent);color:#05122b}
  .actions .dismiss{background:#2a3550;color:var(--text)}
  .badge{color:var(--muted);font-size:.82rem;text-transform:capitalize}
  .foot{color:var(--muted);font-size:.78rem;margin-top:36px;text-align:center;border-top:1px solid var(--border);padding-top:18px}
  .foot code{background:var(--panel-2);border:1px solid var(--border);border-radius:4px;padding:1px 6px}
  .foot a{color:var(--accent)}
</style>
</head>
<body>
<div class="banner">Live demo · running the mock pipeline over a sample dataset · <a href="https://github.com/anishgupta-global/ai-customer-intelligence-platform">source on GitHub</a></div>
<div class="topbar">
  <div class="brand"><span class="logo" aria-hidden="true"></span> AI Customer Intelligence <small>· Demo Org</small></div>
  <div class="conn"><span class="dot" aria-hidden="true"></span> 4 connectors syncing</div>
</div>
<main>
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
  <p class="foot">Static showcase build · data is the real output of the deterministic mock pipeline (<code>@acip/ai</code> + <code>@acip/core</code>) over <code>examples/sample-feedback.json</code>. The full app adds Postgres+pgvector, Redis/BullMQ, live connectors, and real-LLM enrichment — run it with <code>docker compose --profile app up</code>. <a href="https://github.com/anishgupta-global/ai-customer-intelligence-platform">GitHub →</a></p>
</main>
<script>
const DATA = ${JSON.stringify(data)};
const S = DATA.summary, CORPUS = DATA.corpus;
const money = v => v>=1000 ? "$"+Math.round(v/1000)+"k" : "$"+Math.round(v);
const sClass = s => s==="positive"?"pos":s==="negative"?"neg":"neu";
const kindPill = k => k==="bug"?"bug":k==="pricing"?"pricing":"ux";
const esc = s => (s||"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));

function renderTiles(){
  const t=[["Feedback items",S.totalItems],["Last 7 days",S.itemsLast7d],["Themes",S.clusterCount],["Revenue at risk",money(S.revenueAtRisk),"neg"]];
  document.getElementById("tiles").innerHTML=t.map(([l,v,c])=>\`<div class="tile"><div class="label">\${l}</div><div class="value \${c||""}">\${v}</div></div>\`).join("");
  const neg=S.sentiment.negative||0,neu=S.sentiment.neutral||0,pos=S.sentiment.positive||0,tot=neg+neu+pos||1;
  document.getElementById("sentbar").innerHTML=\`<span style="width:\${neg/tot*100}%;background:var(--neg)"></span><span style="width:\${neu/tot*100}%;background:#39435f"></span><span style="width:\${pos/tot*100}%;background:var(--pos)"></span>\`;
  document.getElementById("legend").innerHTML=\`<span><span class="swatch" style="background:var(--neg)"></span>Negative <b>\${neg}</b></span><span><span class="swatch" style="background:#39435f"></span>Neutral <b>\${neu}</b></span><span><span class="swatch" style="background:var(--pos)"></span>Positive <b>\${pos}</b></span>\`;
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
  const qt=q.toLowerCase().match(/[a-z]+/g)||[];
  const terms=qt.filter(t=>t.length>2&&!STOP.has(t));
  const scored=CORPUS.map(c=>{const hay=(c.message+" "+c.topic+" "+c.intent).toLowerCase();let s=0;for(const t of terms)if(hay.includes(t))s++;if(c.sentiment==="negative"&&(terms.includes("churn")||terms.includes("cancel")||terms.includes("pain")))s+=0.5;return{c,s};});
  scored.sort((a,b)=>b.s-a.s);
  const hits=scored.filter(x=>x.s>0).slice(0,4).map(x=>x.c);
  const pick=hits.length?hits:CORPUS.filter(c=>c.sentiment==="negative").slice(0,4);
  const lines=["Top opportunities right now:"];
  S.topOpportunities.slice(0,3).forEach(o=>lines.push(\`- \${o.title} (score \${o.score}, \${o.itemCount} reports, \${money(o.revenueAtRisk)} at risk)\`));
  lines.push("","Most relevant feedback for your question:");
  pick.forEach(c=>lines.push(\`- [\${c.id}] (\${c.source}, \${c.sentiment}) "\${c.message.slice(0,150)}"\`));
  const cites=pick.length;
  document.getElementById("answer").innerHTML=\`<div class="answer">\${esc(lines.join("\\n")).replace(/\\[([a-z0-9-]+)\\]/gi,'<span class="cite">[$1]</span>')}</div><p class="cites">Cited \${cites} feedback item(s) · grounded in real records.</p><p class="note">mock copilot: deterministic retrieval without LLM reasoning — the deployed app uses Claude tool-calling for full answers.</p>\`;
}
const CHIPS=["Why is churn increasing?","What features should we build next?","Which complaints affect enterprise customers?","Summarize this week's pain points."];
document.getElementById("chips").innerHTML=CHIPS.map(c=>\`<button class="chip">\${c}</button>\`).join("");
document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{document.getElementById("q").value=b.textContent;copilot(b.textContent);});
document.getElementById("ask").onclick=()=>copilot(document.getElementById("q").value);
document.getElementById("q").addEventListener("keydown",e=>{if(e.key==="Enter")copilot(e.target.value);});
renderTiles();renderRecs();renderOpps();renderFeed();copilot(document.getElementById("q").value);
</script>
</body>
</html>`;

writeFileSync(join(root, "demo", "index.html"), html);
console.log("wrote demo/index.html (" + html.length + " bytes)");

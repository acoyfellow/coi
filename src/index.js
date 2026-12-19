import { compile, verifyArtifact, runArtifact } from "./domain/index.js";
import { MCP_TOOLS, handleMcpCall } from "./mcp.js";

const LLMS_TXT = `# coi
> Compile repetitive LLM calls once, then run them with zero tokens — and fall back to the LLM only when unsure.

Site: https://coi.customer0.dev
Repo: https://github.com/acoyfellow/coi

## Stack
- accrete: zero container-seconds for coding tools
- amber: durable pause/resume for agent-written JS
- assay: parallel airgapped grading
- baro: sub-1KB neural edge backpressure
- coi: zero token-seconds for repetitive LLM calls

## MCP Endpoint
POST /mcp (JSON-RPC 2.0: initialize, tools/list, tools/call)
Tools: coi_compile, coi_verify, coi_run
`;

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#141312"/><circle cx="32" cy="32" r="18" fill="none" stroke="#f38020" stroke-width="5"/><circle cx="32" cy="32" r="6" fill="#f38020"/></svg>`;

const STATUS_JSON = {
  schema: "coi.status.v1",
  updatedAt: "2026-12-19",
  proven: [
    "360/360 (100%, 95% CI [0.9894, 1.0]) unseen parity across x86_64 Node, Bun, isolated recipient, and physical $35 ARM64 R36S (60.97 MiB peak RAM, 61.25 C peak SoC).",
    "Sanitized real Node v22 failure triage: 10/10 tests pass, 87 redactions, zero secrets, isolated disconnected execution, abstain/tamper/revoke/rollback, kilnClean=true."
  ],
  notProvenYet: [
    "99% live recurring token reduction against an approved metered frontier LLM comparator on unseen production traffic.",
    "Calibrated physical joules-per-decision measurement (requires inline USB hardware power meter)."
  ],
  whatTurnedOutWrong: [
    "100-agent sharing (4,560 units, 5 seeds) achieved 20.65x-38.91x cold/agg duplicate-cost reduction (honest miss vs 100x), and blind local override adaptation scored 0.000 (S1 disqualified)."
  ]
};

const LANDING_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#141312" media="(prefers-color-scheme: dark)">
<title>coi · System 0 for AI agents</title>
<meta name="description" content="Compile repetitive LLM calls once into <5 KB signed JS artifacts, then run them with zero tokens — falling back to your LLM only when unsure.">
<link rel="canonical" href="https://coi.customer0.dev/">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="coi">
<meta property="og:url" content="https://coi.customer0.dev/">
<meta property="og:title" content="coi: compile repetitive LLM calls once">
<meta property="og:description" content="Run compiled artifacts with zero tokens on Cloudflare Workers, Node, Bun, and $35 ARM64 Linux. Fall back to your LLM only when unsure.">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"SoftwareSourceCode","name":"coi","url":"https://coi.customer0.dev/","codeRepository":"https://github.com/acoyfellow/coi","license":"https://opensource.org/licenses/MIT","programmingLanguage":"JavaScript","runtimePlatform":"Cloudflare Workers"}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,wght@6..144,300..700&family=Google+Sans+Mono:wght@400;500&display=swap">
<style>
  :root {
    --bg: #ffffff;
    --surface: #faf9f7;
    --surface-2: #f3f1ed;
    --ink: #141312;
    --muted: #66615b;
    --line: rgba(20, 19, 18, 0.11);
    --line-strong: rgba(20, 19, 18, 0.22);
    --accent: #f38020;
    --good: #15803d;
    --bad: #b91c1c;
    --warn: #b45309;
    --sans: "Google Sans Flex", "Inter", ui-sans-serif, system-ui, -apple-system, sans-serif;
    --mono: "Google Sans Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #141312;
      --surface: #1b1917;
      --surface-2: #24211e;
      --ink: #f5f3ef;
      --muted: #a69f96;
      --line: rgba(245, 243, 239, 0.11);
      --line-strong: rgba(245, 243, 239, 0.24);
      --good: #4ade80;
      --bad: #f87171;
      --warn: #fbbf24;
    }
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.6 var(--sans); -webkit-font-smoothing: antialiased; }
  .wrap { max-width: 960px; margin: 0 auto; padding: 28px 20px 84px; }
  nav { display: flex; justify-content: space-between; align-items: center; padding-bottom: 24px; border-bottom: 1px solid var(--line); font-size: 13px; }
  .brand { display: inline-flex; align-items: center; gap: 9px; font-weight: 600; letter-spacing: -0.02em; color: var(--ink); text-decoration: none; font-size: 15px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--accent); display: inline-block; }
  .links { display: flex; gap: 18px; }
  .links a { color: var(--muted); text-decoration: none; }
  .links a:hover { color: var(--ink); }
  .hero { padding: 56px 0 40px; }
  .eyebrow { font: 500 12px/1 var(--mono); text-transform: uppercase; letter-spacing: 0.08em; color: var(--accent); margin-bottom: 14px; }
  h1 { font-size: clamp(36px, 6vw, 56px); line-height: 1.04; letter-spacing: -0.035em; font-weight: 600; margin: 0 0 18px; max-width: 18ch; }
  .lead { font-size: 17px; line-height: 1.55; color: var(--muted); max-width: 58ch; margin: 0 0 24px; }
  .lead strong { color: var(--ink); font-weight: 500; }
  .pills { display: flex; gap: 8px; flex-wrap: wrap; }
  .pill { font: 500 12px/1 var(--mono); padding: 7px 10px; border: 1px solid var(--line); border-radius: 999px; color: var(--muted); background: var(--surface); }
  .workbench { border: 1px solid var(--line); border-radius: 14px; background: var(--surface); overflow: hidden; margin: 12px 0 48px; }
  .wb-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px 18px; border-bottom: 1px solid var(--line); }
  .wb-title { font: 500 13px/1 var(--mono); color: var(--muted); }
  .wb-grid { display: grid; grid-template-columns: 1.15fr 1fr; }
  @media (max-width: 720px) { .wb-grid { grid-template-columns: 1fr; } }
  .wb-pane { padding: 18px; }
  .wb-pane + .wb-pane { border-left: 1px solid var(--line); background: var(--bg); }
  @media (max-width: 720px) { .wb-pane + .wb-pane { border-left: 0; border-top: 1px solid var(--line); } }
  .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  button { font: 500 13px/1 var(--sans); padding: 9px 13px; border-radius: 8px; border: 1px solid var(--line-strong); background: var(--bg); color: var(--ink); cursor: pointer; transition: border-color .12s, transform .08s; }
  button:hover { border-color: var(--ink); }
  button:active { transform: translateY(1px); }
  button.primary { background: var(--ink); color: var(--bg); border-color: var(--ink); }
  button.primary:hover { background: var(--accent); border-color: var(--accent); color: #141312; }
  button.danger { color: var(--bad); border-color: color-mix(in srgb, var(--bad) 35%, transparent); }
  input { width: 100%; font: 13px/1.4 var(--mono); padding: 10px 12px; border-radius: 8px; border: 1px solid var(--line-strong); background: var(--bg); color: var(--ink); margin: 12px 0 10px; }
  input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
  .metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
  .metric { padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); }
  .metric .k { font: 11px/1 var(--mono); color: var(--muted); text-transform: uppercase; }
  .metric .v { font: 600 16px/1.2 var(--mono); margin-top: 4px; }
  pre { margin: 0; padding: 14px; border-radius: 8px; background: var(--surface); border: 1px solid var(--line); font: 12.5px/1.5 var(--mono); overflow: auto; white-space: pre-wrap; }
  section { padding: 32px 0; border-top: 1px solid var(--line); }
  h2 { font-size: 19px; letter-spacing: -0.02em; font-weight: 600; margin: 0 0 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th, td { padding: 10px 8px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; }
  th { font: 500 11.5px/1 var(--mono); color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
  .good { color: var(--good); } .warn { color: var(--warn); } .bad { color: var(--bad); }
  code { font-family: var(--mono); font-size: 12.5px; }
  footer { padding-top: 28px; border-top: 1px solid var(--line); font-size: 13px; color: var(--muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
</style>
</head>
<body>
<div class="wrap">
  <nav>
    <a class="brand" href="/"><span class="dot"></span>coi</a>
    <div class="links">
      <a href="/llms.txt">llms.txt</a>
      <a href="/status.json">status.json</a>
      <a href="https://github.com/acoyfellow/coi">github</a>
    </div>
  </nav>

  <header class="hero">
    <div class="eyebrow">System 0 · zero containers · zero tokens on repeat</div>
    <h1>System 0 for AI agents.</h1>
    <p class="lead">
      <strong>coi</strong> turns repeated classification, routing, and triage traces into a <strong>&lt; 5 KB SHA-256-signed JavaScript artifact</strong>. Run every later call in &lt; 1 ms with 0 tokens — and return <code>{ abstain: true }</code> to fall back to your LLM only when unsure.
    </p>
    <div class="pills">
      <span class="pill">Cloudflare Workers</span>
      <span class="pill">Node &amp; Bun</span>
      <span class="pill">$35 ARM64 Linux</span>
      <span class="pill">MCP /mcp</span>
    </div>
  </header>

  <div class="workbench">
    <div class="wb-head">
      <span class="wb-title">LIVE WORKER BENCH · /api/compile · /api/run</span>
      <button class="primary" id="compileBtn">1. Compile CI traces</button>
    </div>
    <div class="wb-grid">
      <div class="wb-pane">
        <div class="metrics">
          <div class="metric"><div class="k">artifact</div><div class="v" id="mSize">—</div></div>
          <div class="metric"><div class="k">held-out</div><div class="v" id="mAcc">—</div></div>
          <div class="metric"><div class="k">tokens</div><div class="v good" id="mTok">0</div></div>
        </div>
        <div style="font-size:13px;color:var(--muted)" id="compNote">Compile 8 training traces + 5 held-out probes (including 1 out-of-scope probe) on this Worker.</div>
        <input id="probe" value="Cannot find package 'zod' imported from worker.mjs ERR_MODULE_NOT_FOUND">
        <div class="row">
          <button class="primary" id="runBtn">2. Run (0 tokens)</button>
          <button id="oosBtn">Out-of-scope → Abstain</button>
          <button class="danger" id="tamperBtn">Tamper → Reject</button>
        </div>
      </div>
      <div class="wb-pane">
        <pre id="out">Click "1. Compile CI traces" to run live on this Worker.</pre>
      </div>
    </div>
  </div>

  <section>
    <h2>Measured numbers</h2>
    <table>
      <thead><tr><th>check</th><th>result</th></tr></thead>
      <tbody>
        <tr><td>Cross-runtime unseen parity (Node, Bun, isolated recipient, physical ARM64 R36S)</td><td><strong class="good">360 / 360</strong> (100%, 95% CI [0.989, 1.0])</td></tr>
        <tr><td>Physical $35 ARM64 handheld peak RAM &amp; thermals</td><td><strong>60.97 MiB</strong> (&lt;64 MiB) · <strong>61.25 °C</strong> (&lt;65 °C)</td></tr>
        <tr><td>Tamper / negative / rollback checks</td><td><strong>0</strong> unauthorized · <strong>60 / 60</strong> rejected · <strong>3 / 3</strong> rollbacks</td></tr>
        <tr><td>Collective 100-agent sharing (4,560 units, 5 seeds, blind-scored)</td><td><strong>20.65×–38.91×</strong> reduction <span class="warn">(honest miss vs 100×)</span></td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>System 0, System 1, System 2</h2>
    <table>
      <thead><tr><th>system</th><th>what it is</th><th>cost</th></tr></thead>
      <tbody>
        <tr><td><strong>S0 — coi</strong></td><td>&lt; 5 KB SHA-256-signed JS artifact on Workers, Node, Bun, or $35 ARM64. Abstains cleanly when unsure.</td><td><strong class="good">0 tokens · &lt; 1 ms</strong></td></tr>
        <tr><td><strong>S1</strong></td><td>Small/fast LLMs, fine-tuned SLMs (e.g. Tinker), neural classifiers</td><td>~1% of frontier</td></tr>
        <tr><td><strong>S2</strong></td><td>Frontier LLMs for novel, ambiguous, or multi-step reasoning</td><td>100% (deliberate)</td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>Stack</h2>
    <table>
      <thead><tr><th>tool</th><th>eliminates</th></tr></thead>
      <tbody>
        <tr><td><a href="https://accrete.customer0.dev" style="color:var(--ink)"><strong>accrete</strong></a></td><td>Container-seconds for npm CLIs and agent scripts</td></tr>
        <tr><td><a href="https://amber.customer0.dev" style="color:var(--ink)"><strong>amber</strong></a></td><td>Replay overhead when pausing agent-written JS across hours or days</td></tr>
        <tr><td><strong>coi</strong></td><td>Token-seconds for repetitive LLM calls (with automatic abstain fallback)</td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>Deploy or connect an agent</h2>
    <pre>pi install git:github.com/acoyfellow/coi
# MCP endpoint: https://coi.customer0.dev/mcp (tools: coi_compile, coi_verify, coi_run)
# Deploy your own: git clone https://github.com/acoyfellow/coi && cd coi && npx wrangler deploy</pre>
  </section>

  <footer>
    <span>coi · open source MIT · deploy to your own Cloudflare account</span>
    <span><a href="/status.json" style="color:var(--muted)">status.json</a> · <a href="/llms.txt" style="color:var(--muted)">llms.txt</a></span>
  </footer>
</div>

<script>
const SAMPLE_TRAIN = [
  { input: "Error: Cannot find module '@coi/core' ERR_MODULE_NOT_FOUND", label: "dependency_missing" },
  { input: "npm ERR! missing peer dependency package json", label: "dependency_missing" },
  { input: "Test exceeded timeout 5000ms ETIMEDOUT flake", label: "timeout_flake" },
  { input: "Async hook timed out socket hangup flaky runner", label: "timeout_flake" },
  { input: "AssertionError expected 200 received 500 FAIL regression", label: "assertion_regression" },
  { input: "Snapshot mismatch line 42 expected true actual false", label: "assertion_regression" },
  { input: "FATAL ERROR Reached heap limit JavaScript heap out of memory", label: "oom_memory" },
  { input: "Process killed signal SIGKILL cgroup memory limit exceeded OOM", label: "oom_memory" }
];
const SAMPLE_HELDOUT = [
  { input: "Cannot find package 'zod' ERR_MODULE_NOT_FOUND", label: "dependency_missing" },
  { input: "Suite aborted timeout 3000ms exceeded flake", label: "timeout_flake" },
  { input: "AssertionError expected digest match actual mismatch", label: "assertion_regression" },
  { input: "JavaScript heap out of memory FATAL SIGKILL", label: "oom_memory" },
  { input: "HTTP 503 upstream gateway maintenance window", label: "__abstain__" }
];
let WINNER = null;
document.getElementById('compileBtn').onclick = async () => {
  const res = await fetch('/api/compile', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ train: SAMPLE_TRAIN, heldout: SAMPLE_HELDOUT }) });
  const d = await res.json();
  WINNER = d.winner;
  document.getElementById('mSize').textContent = WINNER.bytes + ' B';
  document.getElementById('mAcc').textContent = Math.round(WINNER.accuracy * 100) + '%';
  document.getElementById('compNote').innerHTML = 'Winner: <code>' + WINNER.kind + '</code> · in-scope ' + WINNER.inScope + ' · abstain ' + WINNER.abstain + ' · sha256 <code>' + WINNER.sha256.slice(0,14) + '…</code>';
  document.getElementById('out').textContent = JSON.stringify({ compiled: WINNER.kind, bytes: WINNER.bytes, sha256: WINNER.sha256 }, null, 2);
};
async function runInput(text, tamper=false) {
  if (!WINNER) await document.getElementById('compileBtn').onclick();
  const artifact = JSON.parse(JSON.stringify(WINNER.artifact));
  if (tamper) artifact._tampered = true;
  const res = await fetch('/api/run', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ artifact, expectedSha256: WINNER.sha256, input: text }) });
  document.getElementById('out').textContent = JSON.stringify(await res.json(), null, 2);
}
document.getElementById('runBtn').onclick = () => runInput(document.getElementById('probe').value, false);
document.getElementById('oosBtn').onclick = () => { const s = 'HTTP 503 upstream gateway maintenance window'; document.getElementById('probe').value = s; runInput(s, false); };
document.getElementById('tamperBtn').onclick = () => runInput(document.getElementById('probe').value, true);
</script>
</body></html>`;

function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;

    if (p === "/" && request.method === "GET") {
      return new Response(LANDING_HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    if (p === "/favicon.svg") {
      return new Response(FAVICON_SVG, { headers: { "content-type": "image/svg+xml; charset=utf-8" } });
    }
    if (p === "/llms.txt") {
      return new Response(LLMS_TXT, { headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    if (p === "/status.json") {
      return jsonRes(STATUS_JSON);
    }
    if (p === "/api/compile" && request.method === "POST") {
      const body = await request.json();
      return jsonRes(await compile(body.train || [], { heldout: body.heldout || [] }));
    }
    if (p === "/api/verify" && request.method === "POST") {
      const body = await request.json();
      return jsonRes(await verifyArtifact(body.artifact, body.expectedSha256, body.revokedDigests || []));
    }
    if (p === "/api/run" && request.method === "POST") {
      const body = await request.json();
      if (body.expectedSha256) {
        const check = await verifyArtifact(body.artifact, body.expectedSha256, body.revokedDigests || []);
        if (!check.ok) return jsonRes(check, 400);
      }
      return jsonRes({ ok: true, tokensUsed: 0, ...runArtifact(body.artifact, body.input) });
    }
    if (p === "/mcp" && request.method === "POST") {
      const rpc = await request.json();
      const id = rpc.id ?? null;
      try {
        if (rpc.method === "initialize") {
          return jsonRes({ jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "coi", version: "0.1.0" }, capabilities: { tools: {} } } });
        }
        if (rpc.method === "tools/list") {
          return jsonRes({ jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } });
        }
        if (rpc.method === "tools/call") {
          const out = await handleMcpCall(rpc.params?.name, rpc.params?.arguments || {});
          return jsonRes({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out) }] } });
        }
        return jsonRes({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${rpc.method}` } }, 404);
      } catch (err) {
        return jsonRes({ jsonrpc: "2.0", id, error: { code: -32000, message: err.message } }, 500);
      }
    }
    return new Response("Not Found", { status: 404 });
  }
};

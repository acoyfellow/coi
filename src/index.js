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
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>coi — Compile repetitive LLM calls once, run with zero tokens</title>
<meta name="description" content="Compile repetitive LLM calls once into <5 KB signed JS artifacts, then run them with zero tokens — falling back to your LLM only when unsure.">
<style>
  :root{--bg:#0a0d12;--panel:#11161f;--line:#1f2a38;--fg:#e8eef5;--mut:#8b9cb0;--accent:#f6821f;--good:#22c55e;--bad:#ef4444;--warn:#f59e0b}
  *{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 system-ui,-apple-system,sans-serif;max-width:920px;margin-inline:auto;padding:28px 18px 64px}
  h1{font-size:30px;letter-spacing:-.02em;margin:0 0 8px} h2{font-size:17px;margin:28px 0 10px;letter-spacing:-.01em}
  p{margin:0 0 12px;color:#c7d3e0} .mut{color:var(--mut);font-size:13px}
  a{color:var(--accent);text-decoration:none} a:hover{text-decoration:underline}
  .card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:16px;margin:14px 0}
  .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  button{font:inherit;font-size:13px;font-weight:600;border-radius:7px;border:1px solid var(--line);background:#18212e;color:var(--fg);padding:8px 12px;cursor:pointer}
  button.primary{background:var(--accent);color:#0a0d12;border-color:var(--accent)}
  button.danger{background:#2a1418;border-color:#5a2329;color:#fca5a5}
  input,pre,code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px}
  input{width:100%;padding:9px 10px;border-radius:7px;border:1px solid var(--line);background:#090c11;color:var(--fg)}
  pre{background:#080b10;border:1px solid var(--line);border-radius:8px;padding:12px;overflow:auto;margin:10px 0 0}
  table{width:100%;border-collapse:collapse;font-size:13px} th,td{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left}
  .good{color:var(--good)} .bad{color:var(--bad)} .warn{color:var(--warn)}
  .nav{display:flex;justify-content:space-between;align-items:center;margin-bottom:24px;font-size:13px}
</style>
</head>
<body>
<div class="nav">
  <strong>coi.customer0.dev</strong>
  <div class="row">
    <a href="/llms.txt">llms.txt</a>
    <a href="/status.json">status.json</a>
    <a href="https://github.com/acoyfellow/coi">GitHub</a>
  </div>
</div>

<h1>coi</h1>
<p><strong>Compile repetitive LLM calls once, then run them with zero tokens.</strong><br>
Open source. Deploy it to your own Cloudflare account. Runs identically on Cloudflare Workers, Node, Bun, and $35 ARM64 Linux — returning <code>{ abstain: true }</code> to fall back to your LLM only when unsure.</p>

<div class="card">
  <div class="row" style="justify-content:space-between;margin-bottom:10px">
    <strong>Try it in 5 seconds (live Worker execution)</strong>
    <button class="primary" id="compileBtn">1. Compile 12 CI Traces</button>
  </div>
  <div id="compOut" class="mut">Click Compile to train competing zero-token artifacts (sparse linear + token rules) and seal the winner by canonical SHA-256.</div>
  <div style="margin-top:12px">
    <input id="probe" value="Cannot find package 'zod' imported from worker.mjs ERR_MODULE_NOT_FOUND">
    <div class="row" style="margin-top:8px">
      <button class="primary" id="runBtn">2. Run (0 tokens)</button>
      <button id="oosBtn">Test Out-of-Scope (Abstain → LLM)</button>
      <button class="danger" id="tamperBtn">Test Tamper Reject</button>
    </div>
    <pre id="out">Ready.</pre>
  </div>
</div>

<h2>Numbers (from sealed receipts)</h2>
<div class="card">
<table>
  <tr><td>Cross-runtime unseen parity (Node, Bun, isolated recipient, physical ARM64 R36S)</td><td><strong class="good">360 / 360</strong> (100%, 95% CI [0.989, 1.0])</td></tr>
  <tr><td>Physical $35 ARM64 handheld peak RAM &amp; thermals</td><td><strong>60.97 MiB</strong> (&lt;64 MiB) · <strong>61.25 °C</strong> (&lt;65 °C)</td></tr>
  <tr><td>Tamper / negative / rollback checks</td><td><strong>0</strong> unauthorized · <strong>60/60</strong> rejected · <strong>3/3</strong> rollbacks</td></tr>
  <tr><td>Collective 100-agent sharing (4,560 units, 5 seeds, blind-scored)</td><td><strong>20.65×–38.91×</strong> reduction <span class="warn">(honest miss vs 100×)</span></td></tr>
</table>
</div>

<h2>Connect any agent (MCP) or Pi</h2>
<pre>pi install git:github.com/acoyfellow/coi
# or add MCP server: https://coi.customer0.dev/mcp (tools: coi_compile, coi_verify, coi_run)</pre>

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
  document.getElementById('compOut').innerHTML = 'Winner: <b>' + WINNER.kind + '</b> · <b>' + WINNER.bytes + ' B</b> · held-out <b>' + Math.round(WINNER.accuracy*100) + '%</b> (in ' + WINNER.inScope + ', abstain ' + WINNER.abstain + ') · sha256 <code>' + WINNER.sha256.slice(0,16) + '…</code>';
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

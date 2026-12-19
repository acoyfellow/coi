import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

test("Worker serves landing page, llms.txt, and status.json", async () => {
  const r1 = await worker.fetch(new Request("https://coi.customer0.dev/"));
  assert.equal(r1.status, 200);
  assert.match(await r1.text(), /Compile repetitive LLM calls once/);

  const r2 = await worker.fetch(new Request("https://coi.customer0.dev/llms.txt"));
  assert.equal(r2.status, 200);
  assert.match(await r2.text(), /coi_compile/);

  const r3 = await worker.fetch(new Request("https://coi.customer0.dev/status.json"));
  assert.equal(r3.status, 200);
  const st = await r3.json();
  assert.equal(st.schema, "coi.status.v1");
});

test("MCP JSON-RPC initialize, tools/list, and tools/call work end-to-end", async () => {
  const listRes = await worker.fetch(new Request("https://coi.customer0.dev/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
  }));
  const listBody = await listRes.json();
  assert.deepEqual(listBody.result.tools.map((t) => t.name), ["coi_compile", "coi_verify", "coi_run", "coi_verify_wasm", "coi_attest_wasm"]);

  const compRes = await worker.fetch(new Request("https://coi.customer0.dev/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 2, method: "tools/call",
      params: {
        name: "coi_compile",
        arguments: {
          train: [
            { input: "ERR_MODULE_NOT_FOUND zod", label: "dep" },
            { input: "ETIMEDOUT socket hangup", label: "timeout" }
          ]
        }
      }
    })
  }));
  const compData = JSON.parse((await compRes.json()).result.content[0].text);
  assert.ok(compData.winner.sha256.length === 64);

  const runRes = await worker.fetch(new Request("https://coi.customer0.dev/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 3, method: "tools/call",
      params: {
        name: "coi_run",
        arguments: { artifact: compData.winner.artifact, expectedSha256: compData.winner.sha256, input: "ERR_MODULE_NOT_FOUND react" }
      }
    })
  }));
  const runData = JSON.parse((await runRes.json()).result.content[0].text);
  assert.equal(runData.ok, true);
  assert.equal(runData.tokensUsed, 0);
  assert.equal(runData.label, "dep");
  assert.equal(runData.abstain, false);
});

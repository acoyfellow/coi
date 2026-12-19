// Runs under both `node --test` (npm test) and `bun test` via node:test.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyWasmKernel, parseWasmSections, scanCodeSection } from "../src/verify/wasm-verifier.js";
import { emitSdfWasmKernel, referenceSdfOracle } from "../src/targets/wasm-emitter.js";
import { attestWasmKernel } from "../src/attest/attestor.js";
import { defaultProbes } from "../src/wasm-kernel.js";
import worker from "../src/index.js";

const b64ToBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const post = (path, body) => worker.fetch(new Request(`https://coi.customer0.dev${path}`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
}));
const mcp = async (name, args) => {
  const res = await post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  return JSON.parse((await res.json()).result.content[0].text);
};

async function verifyReceipt(kernel) {
  const pubKey = await crypto.subtle.importKey("raw", b64ToBytes(kernel.ed25519_pubkey_b64), { name: "Ed25519" }, false, ["verify"]);
  const { bytes_b64, ed25519_pubkey_b64, ed25519_sig_b64, ...claim } = kernel;
  return crypto.subtle.verify("Ed25519", pubKey, b64ToBytes(ed25519_sig_b64), new TextEncoder().encode(JSON.stringify(claim)));
}

describe("coi v2: verified Wasm kernel compiler", () => {
  test("pre-run verifier catches malformed magic & maps exact offset", () => {
    const res = verifyWasmKernel(new Uint8Array([0xde, 0xad, 0xbe, 0xef, 1, 0, 0, 0]));
    assert.equal(res.ok, false);
    assert.equal(res.violations[0].code, "MALFORMED_SECTION");
    assert.equal(res.violations[0].location.hexOffset, "0x0");
  });

  test("pre-run verifier catches size budget exceeded", () => {
    const res = verifyWasmKernel(emitSdfWasmKernel(), { maxBytes: 64 });
    assert.equal(res.ok, false);
    assert.ok(res.violations.some((v) => v.code === "SIZE_BUDGET_EXCEEDED"));
  });

  test("pre-run verifier catches corrupted opcode inside code section at the exact offset", () => {
    const kernel = new Uint8Array(emitSdfWasmKernel());
    const at = kernel.length - 2;
    kernel[at] = 0xff;
    const res = verifyWasmKernel(kernel);
    assert.equal(res.ok, false);
    assert.equal(res.violations[0].code, "WASM_VALIDATION_FAILED");
    assert.equal(res.violations[0].location.section, "code");
    assert.equal(res.violations[0].location.offset, at);
  });

  test("codegen-free opcode scanner (Workers fallback) agrees with the engine offset", () => {
    const clean = emitSdfWasmKernel();
    assert.equal(scanCodeSection(clean, parseWasmSections(clean).sections), null);
    const kernel = new Uint8Array(clean);
    kernel[kernel.length - 2] = 0xff;
    const scan = scanCodeSection(kernel, parseWasmSections(kernel).sections);
    assert.equal(scan.offset, kernel.length - 2);
  });

  test("static import/export extraction flags forbidden imports and missing exports", () => {
    const ok = verifyWasmKernel(emitSdfWasmKernel());
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.imports, []);
    assert.deepEqual(ok.exports, ["sdf:function", "memory:memory"]);
    // (import "env" "f" (func)) with an empty type: forbidden import
    const withImport = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 2, 9, 1, 3, 0x65, 0x6e, 0x76, 1, 0x66, 0, 0]);
    const bad = verifyWasmKernel(withImport, { requiredExports: ["sdf"] });
    assert.equal(bad.ok, false);
    assert.deepEqual(bad.imports, ["env.f"]);
    assert.ok(bad.violations.some((v) => v.code === "FORBIDDEN_IMPORT"));
    assert.ok(bad.violations.some((v) => v.code === "MISSING_EXPORT"));
  });

  test("precompiled kernels shipped to Workers are byte-identical to the emitter", () => {
    assert.deepEqual(new Uint8Array(readFileSync(new URL("../src/kernels/sdf.wasm", import.meta.url))), emitSdfWasmKernel());
    assert.deepEqual(new Uint8Array(readFileSync(new URL("../src/kernels/sdf-planted.wasm", import.meta.url))), emitSdfWasmKernel({ plantedBug: true }));
  });

  test("blind-interleaved attestor seals < 1 KB Wasm kernel with parity + teeth bite check + Ed25519 receipt", async () => {
    const res = await attestWasmKernel({
      candidateBytes: emitSdfWasmKernel({ plantedBug: false }),
      plantedFailBytes: emitSdfWasmKernel({ plantedBug: true }),
      referenceOracle: referenceSdfOracle,
      probes: defaultProbes(10000),
      budget: { maxBytes: 8192, allowedImports: [], maxMemoryPages: 4, requiredExports: ["sdf", "memory"] }
    });
    assert.equal(res.ok, true);
    assert.equal(res.kernel.size_bytes, 236);
    assert.equal(res.kernel.imports.length, 0);
    assert.equal(res.kernel.probes, 10000);
    assert.ok(res.kernel.oracle_parity.maxAbsErr < 1e-5);
    assert.equal(res.kernel.bite_check.passed, true);
    assert.equal(await verifyReceipt(res.kernel), true);
  });

  test("attestor accepts precompiled WebAssembly.Module objects (Workers path)", async () => {
    const res = await attestWasmKernel({
      candidateBytes: emitSdfWasmKernel(),
      plantedFailBytes: emitSdfWasmKernel({ plantedBug: true }),
      candidateModule: new WebAssembly.Module(emitSdfWasmKernel()),
      plantedFailModule: new WebAssembly.Module(emitSdfWasmKernel({ plantedBug: true })),
      referenceOracle: referenceSdfOracle,
      probes: defaultProbes(500)
    });
    assert.equal(res.ok, true);
  });

  test("attestor rejects a toothless gate and a wrong candidate kernel", async () => {
    const toothless = await attestWasmKernel({
      candidateBytes: emitSdfWasmKernel(), plantedFailBytes: emitSdfWasmKernel(),
      referenceOracle: referenceSdfOracle, probes: defaultProbes(200)
    });
    assert.equal(toothless.ok, false);
    assert.equal(toothless.stage, "teeth_bite_check");
    const wrong = await attestWasmKernel({
      candidateBytes: emitSdfWasmKernel({ plantedBug: true }), plantedFailBytes: emitSdfWasmKernel({ plantedBug: true }),
      referenceOracle: referenceSdfOracle, probes: defaultProbes(200)
    });
    assert.equal(wrong.ok, false);
    assert.equal(wrong.stage, "parity");
  });
});

describe("coi v2: Wasm kernel HTTP + MCP surface", () => {
  test("POST /api/wasm/verify verifies the built-in kernel and maps a corrupted byte", async () => {
    const r1 = await post("/api/wasm/verify", {});
    assert.equal(r1.status, 200);
    const d1 = await r1.json();
    assert.equal(d1.ok, true);
    assert.equal(d1.kernel, "sdf");
    assert.equal(d1.sizeBytes, 236);

    const bytes = new Uint8Array(emitSdfWasmKernel());
    bytes[bytes.length - 2] = 0xff;
    const r2 = await post("/api/wasm/verify", { kernel_b64: btoa(String.fromCharCode(...bytes)) });
    assert.equal(r2.status, 422);
    const d2 = await r2.json();
    assert.equal(d2.violations[0].location.offset, bytes.length - 2);
    assert.equal(d2.violations[0].location.section, "code");
  });

  test("POST /api/wasm/attest seals a receipt; candidate=planted_fail is rejected", async () => {
    const r1 = await post("/api/wasm/attest", { probes: 2000 });
    assert.equal(r1.status, 200);
    const d1 = await r1.json();
    assert.equal(d1.ok, true);
    assert.equal(d1.kernel.schema, "coi.kernel.v2");
    assert.equal(d1.kernel.probes, 2000);
    assert.equal(await verifyReceipt(d1.kernel), true);

    const r2 = await post("/api/wasm/attest", { candidate: "planted_fail", probes: 500 });
    assert.equal(r2.status, 422);
    assert.equal((await r2.json()).stage, "parity");
  });

  test("MCP coi_verify_wasm and coi_attest_wasm", async () => {
    const v = await mcp("coi_verify_wasm", {});
    assert.equal(v.ok, true);
    assert.deepEqual(v.imports, []);
    const a = await mcp("coi_attest_wasm", { probes: 1000 });
    assert.equal(a.ok, true);
    assert.equal(a.kernel.target, "wasm");
  });

  test("landing page and llms.txt showcase the Wasm kernel", async () => {
    const html = await (await worker.fetch(new Request("https://coi.customer0.dev/"))).text();
    for (const s of ["236 B", "10,000", "1.19e-7", "Ed25519", "/api/wasm/attest"]) assert.ok(html.includes(s), s);
    const llms = await (await worker.fetch(new Request("https://coi.customer0.dev/llms.txt"))).text();
    assert.match(llms, /coi_attest_wasm/);
  });
});

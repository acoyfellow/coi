# coi

**System 0 for AI agents.** Compile repetitive LLM calls once, then run them with zero tokens — handing off to S1/S2 only when unsure.

- **S0 (`coi`):** `< 5 KB` SHA-256-signed JS artifact (`0 tokens`, `< 1 ms`, Workers / Node / Bun / $35 ARM64), or a verified `< 1 KB` WebAssembly kernel (new in v2)
- **S1:** Small/fast LLMs, fine-tuned SLMs, neural classifiers
- **S2:** Frontier LLMs

Open source. **You deploy it to your own Cloudflare account.** It is not a hosted service.  
Site: https://coi.customer0.dev

When an agent or backend makes the same classification, routing, or triage call over and over, `coi` compiles those traces once into competing tiny JavaScript artifacts (sparse linear, token rules, handwritten baseline). It scores them on a disjoint held-out split plus out-of-scope probes, seals the winner by canonical SHA-256, and runs every later call in `< 1 ms` with zero tokens — returning `{ abstain: true }` to fall back to your LLM only when an input is uncertain or out-of-distribution.

> Status: experimental, 0.2. The API may change. Not published to npm yet; install from GitHub.

## Numbers

| | |
|---|---|
| Cross-runtime unseen parity (Node, Bun, isolated recipient, physical $35 ARM64 R36S) | **360 / 360** (100%, 95% CI `[0.989, 1.0]`) |
| Peak memory on physical ARM64 handheld | **60.97 MiB** (< 64 MiB), **61.25 °C** peak (< 65 °C) |
| Unauthorized actions / tamper / rollback checks | **0** unauthorized, **60 / 60** negatives rejected, **3 / 3** rollbacks exact |
| Sanitized real Node v22 failure triage (Phase 2) | **10 / 10** tests pass, **87** redactions, `kilnClean=true` |
| v2 Wasm SDF kernel (blind-interleaved vs JS oracle + planted bug) | **236 bytes**, **0** imports, **10,000** probes, max abs error **1.19e-7**, planted bug rejected, Ed25519-sealed |
| Collective 100-agent sharing (4,560 units, 5 seeds, blind-scored) | **20.65×–38.91×** cold/agg reduction (honest miss vs 100×; S1 override failure documented) |

[`status.json`](status.json) lists what is proven, what is not proven yet, and what turned out to be wrong.

## Where coi fits

| If you need | Use | Why |
|---|---|---|
| Run npm CLIs & agent scripts with zero container-seconds | [**accrete**](https://github.com/acoyfellow/accrete) | Eliminates container overhead for coding tools. |
| Pause and resume agent-written JS across hours or days | [**amber**](https://github.com/acoyfellow/amber) | Durable Durable Object execution with `wait` / `ask`. |
| Grade competing candidate diffs in airgapped boxes | [**assay**](https://github.com/acoyfellow/assay) | Parallel verification and sealed digests. |
| Sub-millisecond edge spend & backpressure throttling | [**baro**](https://github.com/acoyfellow/baro) | `< 1 KB` neural circuit in front of your AI Gateway. |
| Turn repetitive LLM calls into signed zero-token edge artifacts | **coi** | Zero-dependency JS artifacts (`< 5 KB`), canonical SHA-256 tamper gate, confidence-gated LLM fallback, revoke & atomic rollback. |

`coi` stacks cleanly with all four: compile with `coi`, keep/run deterministic tools in `accrete`, shadow-test promotion gates in `amber`, and protect live traffic with `baro`.

## Wasm kernel target (v2)

v2 adds a second compile target next to JS artifacts: a **verified WebAssembly kernel** under 1 KB. The built-in example is a 3D signed-distance kernel, `sdf(x, y, z, t) -> f32` (two moving spheres, smooth union, ground plane). The emitter writes the raw Wasm bytes directly, with no toolchain. The result is **236 bytes with 0 imports** and exports only `sdf` and a single 64 KiB `memory`.

Each kernel goes through three gates:

1. **Pre-run verifier + exact-offset trap mapper** (`src/verify/wasm-verifier.js`). The verifier runs before any kernel code. It checks the magic header and section structure, runs `WebAssembly.validate`, and enforces a size budget, an import allow-list, memory page limits, and required exports. Every violation names the exact byte offset, section, section-relative offset, and a hex window around the fault. Imports and exports are read statically from the binary, so no compile is needed. On runtimes that cannot compile Wasm at runtime (Cloudflare Workers), or that report function-relative offsets (JavaScriptCore/Bun), a code-section opcode scanner finds the module-absolute offset of the bad byte.
2. **Blind-interleaved attestation** (`src/attest/attestor.js`). The attestor shuffles three arms in CSPRNG order: the candidate kernel, the JS reference oracle (exact `Math.fround` f32 math), and a **planted-fail** kernel. It runs all three over the same probes (10,000 by default) and scores parity against the oracle.
3. **Teeth bite-check + Ed25519 receipt**. The planted bug *must* fail. If it passes, the gate counts as toothless and the run is rejected. If the candidate matches the oracle (default tolerance `1e-5`; measured `1.19e-7`), the attestor seals a `coi.kernel.v2` claim: SHA-256, size, imports/exports, probe count, blind order, parity, bite-check, and timing. The claim is signed with a WebCrypto Ed25519 key. The receipt carries the public key and signature, so anyone can check it. The key is ephemeral (generated per attestation), so the receipt proves the claim is intact, not who signed it.

```js
import { verifyWasmKernel } from "./src/verify/wasm-verifier.js";
import { emitSdfWasmKernel, referenceSdfOracle } from "./src/targets/wasm-emitter.js";
import { attestWasmKernel } from "./src/attest/attestor.js";

const kernel = emitSdfWasmKernel();                  // 236-byte Uint8Array
const pre = verifyWasmKernel(kernel, { maxBytes: 1024, allowedImports: [], requiredExports: ["sdf", "memory"] });

const { ok, kernel: receipt } = await attestWasmKernel({
  candidateBytes: kernel,
  plantedFailBytes: emitSdfWasmKernel({ plantedBug: true }),
  referenceOracle: referenceSdfOracle,
  probes,                                            // [[x, y, z, t], ...]
});
```

HTTP and MCP:

| Surface | Purpose |
|---|---|
| `POST /api/wasm/verify` / MCP `coi_verify_wasm` | Pre-run verify `{ kernel_b64? }` (omit to verify the built-in kernel). Returns `422` with offset-mapped violations on failure. |
| `POST /api/wasm/attest` / MCP `coi_attest_wasm` | Attest the built-in kernel `{ candidate?: "sdf" \| "planted_fail", probes?: 1..10000, maxAbsErr? }`. Returns the signed receipt, or `422` with the failing stage. |

Cloudflare Workers block compiling Wasm from bytes at runtime. Because of that, the Worker entry (`src/worker.js`) imports kernels precompiled at deploy time from `src/kernels/*.wasm`. To regenerate them, run `node scripts/build-kernels.mjs`. A test asserts they are byte-identical to the emitter output. Arbitrary uploaded kernels can be **verified** on Workers but not executed there. Attestation of custom kernels runs in Node or Bun.

## Quick start (library)

```js
import { compile, verifyArtifact, runArtifact } from "coi";

const { winner } = await compile(traces, { heldout });
const check = await verifyArtifact(winner.artifact, winner.sha256);
if (!check.ok) throw new Error(check.error);

const out = runArtifact(winner.artifact, "ERR_MODULE_NOT_FOUND: cannot find package 'zod'");
if (out.abstain) {
  // fall back to your LLM only when uncertain or out-of-scope
}
```

## Pi extension

```sh
pi install git:github.com/acoyfellow/coi
export COI_URL=https://coi.example.com COI_TOKEN=...
```

The agent gets `coi_compile`, `coi_verify`, `coi_run`, `coi_revoke`, and `coi_rollback`, and you get `/coi`. The Worker's MCP endpoint (`POST /mcp`) also exposes `coi_verify_wasm` and `coi_attest_wasm`.

## Deploy to your account

You need Node 22 and a Cloudflare account. The Worker uses Cloudflare Workers + KV/D1 (zero containers, zero Python, zero GPU).

```sh
git clone https://github.com/acoyfellow/coi
cd coi && npm test   # or: bun test (same suite, both runners)
# edit wrangler.jsonc: set account_id and routes to your own
npx wrangler secret put COI_TOKEN
npx wrangler deploy
```

## Docs

- Tutorial: [`docs/tutorials/first-deploy.md`](docs/tutorials/first-deploy.md)
- How-to: [`docs/how-to/call-from-any-agent.md`](docs/how-to/call-from-any-agent.md)
- Reference: [`docs/reference/http-api.md`](docs/reference/http-api.md)
- Agent index: [`client/public/llms.txt`](client/public/llms.txt)

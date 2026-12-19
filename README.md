# coi

**System 0 for AI agents.** Compile repetitive LLM calls once, then run them with zero tokens — handing off to S1/S2 only when unsure.

- **S0 (`coi`):** `< 5 KB` SHA-256-signed JS artifact (`0 tokens`, `< 1 ms`, Workers / Node / Bun / $35 ARM64)
- **S1:** Small/fast LLMs, fine-tuned SLMs, neural classifiers
- **S2:** Frontier LLMs

Open source. **You deploy it to your own Cloudflare account.** It is not a hosted service.  
Site: https://coi.customer0.dev

When an agent or backend makes the same classification, routing, or triage call over and over, `coi` compiles those traces once into competing tiny JavaScript artifacts (sparse linear, token rules, handwritten baseline). It scores them on a disjoint held-out split plus out-of-scope probes, seals the winner by canonical SHA-256, and runs every later call in `< 1 ms` with zero tokens — returning `{ abstain: true }` to fall back to your LLM only when an input is uncertain or out-of-distribution.

> Status: experimental, 0.1. The API may change. Not published to npm yet; install from GitHub.

## Numbers

| | |
|---|---|
| Cross-runtime unseen parity (Node, Bun, isolated recipient, physical $35 ARM64 R36S) | **360 / 360** (100%, 95% CI `[0.989, 1.0]`) |
| Peak memory on physical ARM64 handheld | **60.97 MiB** (< 64 MiB), **61.25 °C** peak (< 65 °C) |
| Unauthorized actions / tamper / rollback checks | **0** unauthorized, **60 / 60** negatives rejected, **3 / 3** rollbacks exact |
| Sanitized real Node v22 failure triage (Phase 2) | **10 / 10** tests pass, **87** redactions, `kilnClean=true` |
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

The agent gets `coi_compile`, `coi_verify`, `coi_run`, `coi_revoke`, and `coi_rollback`, and you get `/coi`.

## Deploy to your account

You need Node 22 and a Cloudflare account. The Worker uses Cloudflare Workers + KV/D1 (zero containers, zero Python, zero GPU).

```sh
git clone https://github.com/acoyfellow/coi
cd coi && npm test
# edit wrangler.jsonc: set account_id and routes to your own
npx wrangler secret put COI_TOKEN
npx wrangler deploy
```

## Docs

- Tutorial: [`docs/tutorials/first-deploy.md`](docs/tutorials/first-deploy.md)
- How-to: [`docs/how-to/call-from-any-agent.md`](docs/how-to/call-from-any-agent.md)
- Reference: [`docs/reference/http-api.md`](docs/reference/http-api.md)
- Agent index: [`client/public/llms.txt`](client/public/llms.txt)

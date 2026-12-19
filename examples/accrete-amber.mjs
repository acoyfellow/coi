// Composable stack example: coi + accrete + amber (zero changes to accrete or amber).
// 1. Compile repetitive LLM traces with coi -> < 5 KB signed zero-token artifact.
// 2. Persist the runner in accrete (accrete_keep_script) for zero-container edge execution.
// 3. Use amber (amber_start) to shadow-test for 24h and pause on tool("ask", ...) before promoting.

import { compile, verifyArtifact, runArtifact } from "../src/domain/index.js";

const traces = [
  { input: "ERR_MODULE_NOT_FOUND cannot find package zod", label: "dependency_missing" },
  { input: "ETIMEDOUT socket hangup after 5000ms", label: "timeout_flake" }
];

const { winner } = await compile(traces);
const check = await verifyArtifact(winner.artifact, winner.sha256);
console.log({ compiled: winner.kind, bytes: check.bytes, sha256: check.sha256.slice(0, 16) + "…" });
console.log("in-scope:", runArtifact(winner.artifact, "ERR_MODULE_NOT_FOUND package express"));
console.log("out-of-scope (escalate to LLM):", runArtifact(winner.artifact, "HTTP 503 maintenance window"));

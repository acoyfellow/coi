import test from "node:test";
import assert from "node:assert/strict";
import { compile, verifyArtifact, runArtifact, canonicalEncode, sha256Hex } from "../src/domain/index.js";

const TRAIN = [
  { input: "Error: Cannot find module '@coi/core' ERR_MODULE_NOT_FOUND", label: "dependency_missing" },
  { input: "npm ERR! missing peer dependency package json", label: "dependency_missing" },
  { input: "Test exceeded timeout 5000ms ETIMEDOUT flake", label: "timeout_flake" },
  { input: "Async hook timed out socket hangup flaky runner", label: "timeout_flake" },
  { input: "AssertionError expected 200 received 500 FAIL regression", label: "assertion_regression" },
  { input: "Snapshot mismatch line 42 expected true actual false", label: "assertion_regression" }
];

const HELDOUT = [
  { input: "Cannot find package 'zod' ERR_MODULE_NOT_FOUND", label: "dependency_missing" },
  { input: "Suite aborted timeout 3000ms exceeded flake", label: "timeout_flake" },
  { input: "AssertionError expected digest match actual mismatch", label: "assertion_regression" },
  { input: "HTTP 503 upstream gateway maintenance window", label: "__abstain__" }
];

test("compile produces deterministic winner with 100% held-out & abstain accuracy", async () => {
  const { winner, candidates } = await compile(TRAIN, { heldout: HELDOUT });
  assert.equal(candidates.length, 2);
  assert.equal(winner.accuracy, 1);
  assert.equal(winner.inScope, "3/3");
  assert.equal(winner.abstain, "1/1");
  assert.ok(winner.bytes < 4096);
});

test("verifyArtifact rejects tampered payload and revoked digest fail-closed", async () => {
  const { winner } = await compile(TRAIN, { heldout: HELDOUT });
  const ok = await verifyArtifact(winner.artifact, winner.sha256);
  assert.equal(ok.ok, true);

  const tampered = { ...winner.artifact, minScore: 0.01 };
  const bad = await verifyArtifact(tampered, winner.sha256);
  assert.equal(bad.ok, false);
  assert.equal(bad.error, "TAMPER_DETECTED");

  const revoked = await verifyArtifact(winner.artifact, winner.sha256, [winner.sha256]);
  assert.equal(revoked.ok, false);
  assert.equal(revoked.error, "ARTIFACT_REVOKED");
});

test("canonicalEncode is key-order independent", async () => {
  const a = await sha256Hex(canonicalEncode({ b: 2, a: 1 }));
  const b = await sha256Hex(canonicalEncode({ a: 1, b: 2 }));
  assert.equal(a, b);
});

test("runArtifact abstains cleanly on out-of-scope input", async () => {
  const { winner } = await compile(TRAIN, { heldout: HELDOUT });
  const out = runArtifact(winner.artifact, "user changed theme to dark mode");
  assert.equal(out.abstain, true);
  assert.equal(out.label, null);
});

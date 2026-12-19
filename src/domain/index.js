// Pure domain layer — zero Node/host/network imports.
// Runs identically on Cloudflare Workers, Node, Bun, browsers, and ARM64 Linux.

export function canonicalEncode(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalEncode).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalEncode(value[k])).join(",") + "}";
}

export async function sha256Hex(str) {
  const buf = new TextEncoder().encode(str);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

export function trainRules(train, labels) {
  const counts = Object.fromEntries(labels.map((l) => [l, {}]));
  for (const row of train) {
    for (const tok of new Set(tokenize(row.input))) {
      counts[row.label][tok] = (counts[row.label][tok] || 0) + 1;
    }
  }
  const rules = {};
  for (const l of labels) {
    rules[l] = Object.fromEntries(
      Object.entries(counts[l])
        .map(([tok, c]) => {
          let other = 0;
          for (const ol of labels) if (ol !== l) other += counts[ol][tok] || 0;
          return [tok, Math.round((c - other * 0.8) * 100) / 100];
        })
        .filter(([, s]) => s > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 16)
    );
  }
  return { schema: "coi.artifact.v1", kind: "rules", labels, rules, minScore: 1.0 };
}

export function trainLinear(train, labels, opts = {}) {
  const epochs = opts.epochs ?? 80;
  const lr = opts.lr ?? 0.25;
  const l2 = opts.l2 ?? 0.005;
  const vocabSet = new Set();
  for (const r of train) for (const t of tokenize(r.input)) vocabSet.add(t);
  const vocab = [...vocabSet].sort().slice(0, 128);
  const idx = Object.fromEntries(vocab.map((w, i) => [w, i]));
  const weights = Object.fromEntries(labels.map((l) => [l, new Array(vocab.length).fill(0)]));
  const bias = Object.fromEntries(labels.map((l) => [l, 0]));

  for (let ep = 0; ep < epochs; ep++) {
    for (const r of train) {
      const feats = new Set(tokenize(r.input).map((t) => idx[t]).filter((i) => i !== undefined));
      const logits = {};
      let maxL = -1e9;
      for (const l of labels) {
        let s = bias[l];
        for (const fi of feats) s += weights[l][fi];
        logits[l] = s;
        if (s > maxL) maxL = s;
      }
      let sumE = 0;
      const probs = {};
      for (const l of labels) { probs[l] = Math.exp(logits[l] - maxL); sumE += probs[l]; }
      for (const l of labels) probs[l] /= sumE;
      for (const l of labels) {
        const g = probs[l] - (r.label === l ? 1 : 0);
        bias[l] -= lr * g;
        for (const fi of feats) weights[l][fi] -= lr * (g + l2 * weights[l][fi]);
      }
    }
  }
  for (const l of labels) {
    weights[l] = weights[l].map((v) => Math.round(v * 1000) / 1000);
    bias[l] = Math.round(bias[l] * 1000) / 1000;
  }
  return { schema: "coi.artifact.v1", kind: "linear", labels, vocab, weights, bias, minConfidence: opts.minConfidence ?? 0.58, minHits: 1 };
}

export function runArtifact(artifact, input) {
  const toks = tokenize(input);
  if (artifact.kind === "rules") {
    let bestL = null, bestS = 0;
    for (const l of artifact.labels) {
      let s = 0;
      for (const t of new Set(toks)) s += artifact.rules[l]?.[t] || 0;
      if (s > bestS) { bestS = s; bestL = l; }
    }
    if (bestL && bestS >= artifact.minScore) {
      return { label: bestL, confidence: Math.round(Math.min(0.99, bestS / (bestS + 1.5)) * 1000) / 1000, abstain: false, reason: "rule_match" };
    }
    return { label: null, confidence: 0, abstain: true, reason: "out_of_scope" };
  }
  if (artifact.kind === "linear") {
    const idx = Object.fromEntries(artifact.vocab.map((w, i) => [w, i]));
    const feats = [...new Set(toks.map((t) => idx[t]).filter((i) => i !== undefined))];
    if (feats.length < (artifact.minHits ?? 1)) {
      return { label: null, confidence: 0, abstain: true, reason: "zero_known_features" };
    }
    const logits = {};
    let maxL = -1e9;
    for (const l of artifact.labels) {
      let s = artifact.bias[l];
      for (const fi of feats) s += artifact.weights[l][fi];
      logits[l] = s;
      if (s > maxL) maxL = s;
    }
    let sumE = 0, bestL = null, bestP = 0;
    for (const l of artifact.labels) sumE += Math.exp(logits[l] - maxL);
    for (const l of artifact.labels) {
      const p = Math.exp(logits[l] - maxL) / sumE;
      if (p > bestP) { bestP = p; bestL = l; }
    }
    const conf = Math.round(bestP * 1000) / 1000;
    if (bestP >= artifact.minConfidence) {
      return { label: bestL, confidence: conf, abstain: false, reason: "linear_confident" };
    }
    return { label: null, confidence: conf, abstain: true, reason: "low_confidence" };
  }
  throw new Error(`Unsupported artifact kind: ${artifact.kind}`);
}

export async function verifyArtifact(artifact, expectedSha256, revokedDigests = []) {
  if (!artifact || typeof artifact !== "object") return { ok: false, error: "INVALID_ARTIFACT" };
  const actualSha256 = await sha256Hex(canonicalEncode(artifact));
  if (expectedSha256 && actualSha256 !== expectedSha256) {
    return { ok: false, error: "TAMPER_DETECTED", expectedSha256, actualSha256 };
  }
  if (revokedDigests.includes(actualSha256)) {
    return { ok: false, error: "ARTIFACT_REVOKED", actualSha256 };
  }
  return { ok: true, sha256: actualSha256, bytes: new TextEncoder().encode(canonicalEncode(artifact)).length };
}

export async function compile(train, { heldout = [] } = {}) {
  const labels = [...new Set(train.map((r) => r.label))];
  const models = [trainLinear(train, labels), trainRules(train, labels)];
  const candidates = [];
  for (const artifact of models) {
    const canonical = canonicalEncode(artifact);
    const sha256 = await sha256Hex(canonical);
    const bytes = new TextEncoder().encode(canonical).length;
    let correct = 0, inScopeOk = 0, inScopeTotal = 0, abstainOk = 0, abstainTotal = 0;
    for (const h of heldout) {
      const out = runArtifact(artifact, h.input);
      const isOos = h.label === "__abstain__" || h.label === null;
      const ok = isOos ? out.abstain === true : (!out.abstain && out.label === h.label);
      if (ok) correct++;
      if (isOos) { abstainTotal++; if (ok) abstainOk++; }
      else { inScopeTotal++; if (ok) inScopeOk++; }
    }
    candidates.push({
      kind: artifact.kind,
      sha256,
      bytes,
      accuracy: heldout.length ? Math.round((correct / heldout.length) * 1000) / 1000 : null,
      inScope: `${inScopeOk}/${inScopeTotal}`,
      abstain: `${abstainOk}/${abstainTotal}`,
      artifact
    });
  }
  candidates.sort((a, b) => ((b.accuracy ?? 0) - (a.accuracy ?? 0)) || (a.bytes - b.bytes));
  return { winner: candidates[0], candidates };
}

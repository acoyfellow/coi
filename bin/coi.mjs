#!/usr/bin/env node
import fs from "node:fs";
import { compile, verifyArtifact, runArtifact } from "../src/domain/index.js";

const [, , cmd, ...rest] = process.argv;
if (!cmd || cmd === "--help" || cmd === "-h") {
  console.log("Usage:\n  coi compile <traces.json> [out.json]\n  coi verify <artifact.json> <sha256>\n  coi run <artifact.json> <input>");
  process.exit(0);
}

if (cmd === "compile") {
  const data = JSON.parse(fs.readFileSync(rest[0], "utf8"));
  const res = await compile(data.train || data, { heldout: data.heldout || [] });
  if (rest[1]) fs.writeFileSync(rest[1], JSON.stringify(res.winner, null, 2));
  console.log(JSON.stringify({ winner: res.winner.kind, sha256: res.winner.sha256, bytes: res.winner.bytes, accuracy: res.winner.accuracy }));
} else if (cmd === "verify") {
  const art = JSON.parse(fs.readFileSync(rest[0], "utf8"));
  const res = await verifyArtifact(art.artifact || art, rest[1] || art.sha256);
  console.log(JSON.stringify(res));
  process.exit(res.ok ? 0 : 1);
} else if (cmd === "run") {
  const art = JSON.parse(fs.readFileSync(rest[0], "utf8"));
  const input = rest.slice(1).join(" ");
  if (art.sha256) {
    const check = await verifyArtifact(art.artifact || art, art.sha256);
    if (!check.ok) { console.error(JSON.stringify(check)); process.exit(1); }
  }
  console.log(JSON.stringify({ ok: true, tokensUsed: 0, ...runArtifact(art.artifact || art, input) }));
} else {
  console.error(`Unknown command: ${cmd}`);
  process.exit(1);
}

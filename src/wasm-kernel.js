// Wasm kernel surface shared by the HTTP API and MCP tools.
import { verifyWasmKernel } from "./verify/wasm-verifier.js";
import { emitSdfWasmKernel, referenceSdfOracle } from "./targets/wasm-emitter.js";
import { attestWasmKernel } from "./attest/attestor.js";

export const MAX_PROBES = 10000;

export function defaultProbes(n = MAX_PROBES) {
  const probes = [];
  for (let i = 0; i < n; i++) {
    probes.push([
      ((i * 37) % 200) / 100 - 1.0,
      ((i * 73) % 200) / 100 - 1.0,
      ((i * 19) % 200) / 100 - 1.0,
      (i % 60) / 30 - 1.0
    ]);
  }
  return probes;
}

function fromBase64(b64) {
  const bin = atob(String(b64));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function budgetFrom(args) {
  return {
    maxBytes: args.maxBytes ?? 8192,
    allowedImports: args.allowedImports ?? [],
    maxMemoryPages: args.maxMemoryPages ?? 4,
    requiredExports: args.requiredExports ?? ["sdf", "memory"]
  };
}

// Pre-run static verification of a Wasm kernel. Pass kernel_b64 to check your own
// bytes; omit it to verify the built-in SDF kernel.
export function verifyKernel(args = {}) {
  let bytes;
  try {
    bytes = args.kernel_b64 ? fromBase64(args.kernel_b64) : emitSdfWasmKernel();
  } catch (err) {
    return { ok: false, error: `kernel_b64 is not valid base64: ${err.message}` };
  }
  return { kernel: args.kernel_b64 ? "custom" : "sdf", ...verifyWasmKernel(bytes, budgetFrom(args)) };
}

// Blind-interleaved attestation of the built-in SDF kernel against the JS oracle
// and a planted-fail kernel. candidate: "sdf" (default) or "planted_fail" to watch
// the gate reject a wrong kernel. ctx.kernels holds precompiled modules on Workers.
export async function attestKernel(args = {}, ctx = {}) {
  const n = Math.max(1, Math.min(MAX_PROBES, Number(args.probes) || MAX_PROBES));
  const usePlanted = args.candidate === "planted_fail";
  const kernels = ctx.kernels || {};
  return attestWasmKernel({
    candidateBytes: emitSdfWasmKernel({ plantedBug: usePlanted }),
    plantedFailBytes: emitSdfWasmKernel({ plantedBug: true }),
    candidateModule: usePlanted ? kernels.planted : kernels.sdf,
    plantedFailModule: kernels.planted,
    referenceOracle: referenceSdfOracle,
    probes: defaultProbes(n),
    budget: { ...budgetFrom(args), maxAbsErr: args.maxAbsErr ?? 1e-5 }
  });
}

// Blind-interleaved Ed25519 attestor (firstlight + teeth pattern)
import { verifyWasmKernel } from '../verify/wasm-verifier.js';

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function shuffleCSPRNG(arr) {
  const a = [...arr];
  const r = new Uint32Array(a.length);
  crypto.getRandomValues(r);
  for (let i = a.length - 1; i > 0; i--) {
    const j = r[i] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function toBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

// candidateModule / plantedFailModule: optional precompiled WebAssembly.Module objects.
// Cloudflare Workers disallow compiling Wasm from bytes at runtime, so the Worker passes
// modules precompiled at deploy time (src/kernels/*.wasm). Node/Bun compile from bytes.
export async function attestWasmKernel({ candidateBytes, plantedFailBytes, candidateModule, plantedFailModule, referenceOracle, probes, budget = {} }) {
  // 1. Pre-run static & security verification
  const precheck = verifyWasmKernel(candidateBytes, {
    maxBytes: budget.maxBytes ?? 8192,
    allowedImports: budget.allowedImports ?? [],
    maxMemoryPages: budget.maxMemoryPages ?? 4,
    requiredExports: budget.requiredExports ?? ['sdf', 'memory']
  });
  if (!precheck.ok) {
    return { ok: false, stage: 'precheck', precheck };
  }

  // 2. Instantiate candidate and planted_fail in isolated Wasm instances (0 imports)
  const candInst = new WebAssembly.Instance(candidateModule || new WebAssembly.Module(candidateBytes), {});
  const failInst = new WebAssembly.Instance(plantedFailModule || new WebAssembly.Module(plantedFailBytes), {});

  const arms = shuffleCSPRNG([
    { id: 'reference_oracle', fn: referenceOracle },
    { id: 'planted_fail', fn: failInst.exports.sdf },
    { id: 'candidate_kernel', fn: candInst.exports.sdf }
  ]);

  // 3. Blind-interleaved evaluation across all probes
  const results = {};
  for (const arm of arms) {
    const t0 = performance.now();
    const outputs = new Float32Array(probes.length);
    for (let i = 0; i < probes.length; i++) {
      const [x, y, z, t] = probes[i];
      outputs[i] = arm.fn(x, y, z, t);
    }
    const elapsedMs = performance.now() - t0;
    results[arm.id] = { outputs, elapsedMs };
  }

  // 4. Score parity & teeth bite-check
  const refOut = results.reference_oracle.outputs;
  const scoreArm = (out) => {
    let maxAbsErr = 0, sumSq = 0;
    for (let i = 0; i < refOut.length; i++) {
      const err = Math.abs(out[i] - refOut[i]);
      if (err > maxAbsErr) maxAbsErr = err;
      sumSq += err * err;
    }
    return { maxAbsErr, rmse: Math.sqrt(sumSq / refOut.length) };
  };

  const candScore = scoreArm(results.candidate_kernel.outputs);
  const failScore = scoreArm(results.planted_fail.outputs);

  const tol = budget.maxAbsErr ?? 1e-5;
  const candidatePass = candScore.maxAbsErr <= tol;
  const biteCheckPass = failScore.maxAbsErr > tol; // teeth: planted bug MUST fail!

  if (!biteCheckPass) {
    return { ok: false, stage: 'teeth_bite_check', reason: 'Gate is toothless: planted_fail passed!', failScore };
  }
  if (!candidatePass) {
    return { ok: false, stage: 'parity', candScore, tol };
  }

  // 5. Seal with SHA-256 + WebCrypto Ed25519 receipt
  const sha256 = await sha256Hex(candidateBytes);
  const keyPair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pubKeyRaw = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));

  const claim = {
    schema: 'coi.kernel.v2',
    target: 'wasm',
    sha256,
    size_bytes: candidateBytes.length,
    imports: precheck.imports,
    exports: precheck.exports,
    probes: probes.length,
    blind_order: arms.map(a => a.id),
    oracle_parity: { maxAbsErr: candScore.maxAbsErr, rmse: candScore.rmse, passed: true },
    bite_check: { plantedMaxAbsErr: failScore.maxAbsErr, passed: true },
    timing_ms: {
      oracle: Number(results.reference_oracle.elapsedMs.toFixed(4)),
      kernel: Number(results.candidate_kernel.elapsedMs.toFixed(4)),
      speedup_x: Number((results.reference_oracle.elapsedMs / Math.max(results.candidate_kernel.elapsedMs, 0.0001)).toFixed(2))
    },
    sealed_at: new Date().toISOString()
  };

  const claimBytes = new TextEncoder().encode(JSON.stringify(claim));
  const sig = new Uint8Array(await crypto.subtle.sign('Ed25519', keyPair.privateKey, claimBytes));

  return {
    ok: true,
    kernel: {
      ...claim,
      bytes_b64: toBase64(candidateBytes),
      ed25519_pubkey_b64: toBase64(pubKeyRaw),
      ed25519_sig_b64: toBase64(sig)
    }
  };
}

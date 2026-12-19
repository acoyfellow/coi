import { compile, verifyArtifact, runArtifact } from "./domain/index.js";
import { verifyKernel, attestKernel } from "./wasm-kernel.js";

export const MCP_TOOLS = [
  {
    name: "coi_compile",
    description: "Compile repetitive LLM {input, label} traces into competing zero-token JS artifacts and return the verified SHA-256 winner.",
    inputSchema: {
      type: "object",
      required: ["train"],
      properties: {
        train: { type: "array", items: { type: "object", required: ["input", "label"] } },
        heldout: { type: "array", items: { type: "object", required: ["input", "label"] } }
      }
    }
  },
  {
    name: "coi_verify",
    description: "Verify canonical SHA-256 integrity and revocation status of a compiled coi artifact.",
    inputSchema: {
      type: "object",
      required: ["artifact", "expectedSha256"],
      properties: {
        artifact: { type: "object" },
        expectedSha256: { type: "string" },
        revokedDigests: { type: "array", items: { type: "string" } }
      }
    }
  },
  {
    name: "coi_run",
    description: "Execute a verified coi artifact with zero tokens. Returns { label, confidence, abstain } so callers fall back to an LLM only when abstain is true.",
    inputSchema: {
      type: "object",
      required: ["artifact", "input"],
      properties: {
        artifact: { type: "object" },
        expectedSha256: { type: "string" },
        input: { type: "string" }
      }
    }
  },
  {
    name: "coi_verify_wasm",
    description: "Pre-run verify a WebAssembly kernel before it executes: magic/section structure, WebAssembly.validate, size budget, allowed imports, memory pages, and required exports. Failures map to the exact byte offset, section, and hex window. Pass kernel_b64 for your own kernel, or omit it to verify the built-in 236-byte SDF kernel.",
    inputSchema: {
      type: "object",
      properties: {
        kernel_b64: { type: "string", description: "Base64 Wasm kernel bytes. Omit to verify the built-in SDF kernel." },
        maxBytes: { type: "number" },
        allowedImports: { type: "array", items: { type: "string" } },
        maxMemoryPages: { type: "number" },
        requiredExports: { type: "array", items: { type: "string" } }
      }
    }
  },
  {
    name: "coi_attest_wasm",
    description: "Blind-interleaved attestation of the built-in Wasm SDF kernel: runs the candidate kernel, the JS reference oracle, and a planted-fail kernel in CSPRNG-shuffled order over up to 10,000 probes, requires oracle parity and a teeth bite-check (the planted bug must fail), then seals a SHA-256 + Ed25519-signed kernel receipt. candidate=planted_fail shows the gate rejecting a wrong kernel.",
    inputSchema: {
      type: "object",
      properties: {
        candidate: { type: "string", enum: ["sdf", "planted_fail"] },
        probes: { type: "number", description: "1..10000 (default 10000)" },
        maxAbsErr: { type: "number", description: "Parity tolerance (default 1e-5)" }
      }
    }
  }
];

export async function handleMcpCall(name, args, ctx = {}) {
  if (name === "coi_compile") return await compile(args.train || [], { heldout: args.heldout || [] });
  if (name === "coi_verify") return await verifyArtifact(args.artifact, args.expectedSha256, args.revokedDigests || []);
  if (name === "coi_run") {
    if (args.expectedSha256) {
      const check = await verifyArtifact(args.artifact, args.expectedSha256);
      if (!check.ok) return { ok: false, error: check.error };
    }
    return { ok: true, tokensUsed: 0, ...runArtifact(args.artifact, args.input) };
  }
  if (name === "coi_verify_wasm") return verifyKernel(args);
  if (name === "coi_attest_wasm") return await attestKernel(args, ctx);
  throw new Error(`Unknown MCP tool: ${name}`);
}

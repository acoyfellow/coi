import { compile, verifyArtifact, runArtifact } from "./domain/index.js";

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
  }
];

export async function handleMcpCall(name, args) {
  if (name === "coi_compile") return await compile(args.train || [], { heldout: args.heldout || [] });
  if (name === "coi_verify") return await verifyArtifact(args.artifact, args.expectedSha256, args.revokedDigests || []);
  if (name === "coi_run") {
    if (args.expectedSha256) {
      const check = await verifyArtifact(args.artifact, args.expectedSha256);
      if (!check.ok) return { ok: false, error: check.error };
    }
    return { ok: true, tokensUsed: 0, ...runArtifact(args.artifact, args.input) };
  }
  throw new Error(`Unknown MCP tool: ${name}`);
}

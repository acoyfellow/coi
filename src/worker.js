// Cloudflare Workers entry. Workers disallow compiling Wasm from bytes at runtime,
// so the kernels are precompiled at deploy time and imported as WebAssembly.Module.
// Regenerate with: node scripts/build-kernels.mjs
import sdf from "./kernels/sdf.wasm";
import planted from "./kernels/sdf-planted.wasm";
import { createWorker } from "./index.js";

export default createWorker({ kernels: { sdf, planted } });

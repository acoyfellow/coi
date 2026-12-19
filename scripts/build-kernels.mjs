// Emits the precompiled Wasm kernels the Worker imports at deploy time.
// Cloudflare Workers disallow WebAssembly compilation from bytes at runtime,
// so src/worker.js imports these files as precompiled WebAssembly.Module objects.
// test/coi-v2.test.mjs asserts these files are byte-identical to the emitter output.
import { writeFileSync } from "node:fs";
import { emitSdfWasmKernel } from "../src/targets/wasm-emitter.js";

const out = new URL("../src/kernels/", import.meta.url);
writeFileSync(new URL("sdf.wasm", out), emitSdfWasmKernel());
writeFileSync(new URL("sdf-planted.wasm", out), emitSdfWasmKernel({ plantedBug: true }));
console.log("wrote src/kernels/sdf.wasm and src/kernels/sdf-planted.wasm");

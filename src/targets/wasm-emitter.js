// Zero-dependency raw WebAssembly binary emitter for System 0 kernels.
// Emits a minimal, zero-import Wasm kernel that evaluates a 3D SDF:
//   sdf(x: f32, y: f32, z: f32, t: f32) -> f32
//   smooth-union of two moving spheres + ground plane (exact IEEE-754 f32)

function uleb(n) {
  const out = [];
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n !== 0) b |= 0x80;
    out.push(b);
  } while (n !== 0);
  return out;
}

function f32Bytes(v) {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, v, true);
  return Array.from(new Uint8Array(buf));
}

function strBytes(s) {
  const enc = Array.from(new TextEncoder().encode(s));
  return [...uleb(enc.length), ...enc];
}

function section(id, payload) {
  return [id, ...uleb(payload.length), ...payload];
}

// Opcodes
const OP = {
  local_get: 0x20, local_set: 0x21, local_tee: 0x22,
  f32_const: 0x43,
  f32_sqrt: 0x91, f32_add: 0x92, f32_sub: 0x93, f32_mul: 0x94, f32_div: 0x95,
  f32_min: 0x96, f32_max: 0x97,
  end: 0x0b
};

// Reference JS oracle (exact f32 math matching the compiled Wasm kernel)
export function referenceSdfOracle(x, y, z, t) {
  const f = Math.fround;
  x = f(x); y = f(y); z = f(z); t = f(t);
  // Sphere 1 at (t * 0.5, 0.2, 0.0), r = 0.65
  const dx1 = f(x - f(t * f(0.5)));
  const dy1 = f(y - f(0.2));
  const dz1 = z;
  const s1 = f(Math.sqrt(f(f(dx1 * dx1) + f(f(dy1 * dy1) + f(dz1 * dz1)))) - f(0.65));

  // Sphere 2 at (-t * 0.5, -0.1, 0.3), r = 0.55
  const dx2 = f(x + f(t * f(0.5)));
  const dy2 = f(y + f(0.1));
  const dz2 = f(z - f(0.3));
  const s2 = f(Math.sqrt(f(f(dx2 * dx2) + f(f(dy2 * dy2) + f(dz2 * dz2)))) - f(0.55));

  // Smooth union k = 0.45
  const k = f(0.45);
  const h = f(Math.max(f(0.0), Math.min(f(1.0), f(f(0.5) + f(f(f(0.5) * f(s2 - s1)) / k)))));
  const mix = f(f(s2 * f(f(1.0) - h)) + f(s1 * h));
  const d = f(mix - f(f(k * h) * f(f(1.0) - h)));

  // Ground plane y + 1.15
  const floorD = f(y + f(1.15));
  return Math.min(d, floorD);
}

export function emitSdfWasmKernel({ plantedBug = false } = {}) {
  // Type 0: (f32, f32, f32, f32) -> f32
  const typeSec = section(1, [1, 0x60, 4, 0x7d, 0x7d, 0x7d, 0x7d, 1, 0x7d]);
  // Function section: 1 func of type 0
  const funcSec = section(3, [1, 0]);
  // Memory section: 1 memory, min=1 page, max=1 page (64 KiB)
  const memSec = section(5, [1, 0x01, 1, 1]);
  // Export section: "sdf" (func 0), "memory" (mem 0)
  const expSec = section(7, [
    2,
    ...strBytes('sdf'), 0x00, 0,
    ...strBytes('memory'), 0x02, 0
  ]);

  // Locals: params 0=x, 1=y, 2=z, 3=t; locals 4=s1, 5=s2, 6=h, 7=tmp
  const body = [
    1, 4, 0x7d, // 4 f32 locals

    // s1 = sqrt((x - t*0.5)^2 + (y - 0.2)^2 + z^2) - 0.65
    OP.local_get, 0, OP.local_get, 3, OP.f32_const, ...f32Bytes(0.5), OP.f32_mul, OP.f32_sub, OP.local_tee, 7, OP.local_get, 7, OP.f32_mul,
    OP.local_get, 1, OP.f32_const, ...f32Bytes(0.2), OP.f32_sub, OP.local_tee, 7, OP.local_get, 7, OP.f32_mul,
    OP.local_get, 2, OP.local_get, 2, OP.f32_mul,
    OP.f32_add, OP.f32_add, OP.f32_sqrt,
    OP.f32_const, ...f32Bytes(plantedBug ? 0.95 : 0.65), OP.f32_sub,
    OP.local_set, 4,

    // s2 = sqrt((x + t*0.5)^2 + (y + 0.1)^2 + (z - 0.3)^2) - 0.55
    OP.local_get, 0, OP.local_get, 3, OP.f32_const, ...f32Bytes(0.5), OP.f32_mul, OP.f32_add, OP.local_tee, 7, OP.local_get, 7, OP.f32_mul,
    OP.local_get, 1, OP.f32_const, ...f32Bytes(0.1), OP.f32_add, OP.local_tee, 7, OP.local_get, 7, OP.f32_mul,
    OP.local_get, 2, OP.f32_const, ...f32Bytes(0.3), OP.f32_sub, OP.local_tee, 7, OP.local_get, 7, OP.f32_mul,
    OP.f32_add, OP.f32_add, OP.f32_sqrt,
    OP.f32_const, ...f32Bytes(0.55), OP.f32_sub,
    OP.local_set, 5,

    // h = max(0, min(1, 0.5 + (0.5 * (s2 - s1)) / 0.45))
    OP.f32_const, ...f32Bytes(0.0),
    OP.f32_const, ...f32Bytes(1.0),
    OP.f32_const, ...f32Bytes(0.5),
    OP.f32_const, ...f32Bytes(0.5),
    OP.local_get, 5, OP.local_get, 4, OP.f32_sub, OP.f32_mul,
    OP.f32_const, ...f32Bytes(0.45), OP.f32_div,
    OP.f32_add, OP.f32_min, OP.f32_max,
    OP.local_set, 6,

    // d = (s2*(1-h) + s1*h) - (0.45*h)*(1-h)
    OP.local_get, 5, OP.f32_const, ...f32Bytes(1.0), OP.local_get, 6, OP.f32_sub, OP.f32_mul,
    OP.local_get, 4, OP.local_get, 6, OP.f32_mul,
    OP.f32_add,
    OP.f32_const, ...f32Bytes(0.45), OP.local_get, 6, OP.f32_mul,
    OP.f32_const, ...f32Bytes(1.0), OP.local_get, 6, OP.f32_sub, OP.f32_mul,
    OP.f32_sub,

    // min(d, y + 1.15)
    OP.local_get, 1, OP.f32_const, ...f32Bytes(1.15), OP.f32_add,
    OP.f32_min,
    OP.end
  ];

  const codeSec = section(10, [1, ...uleb(body.length), ...body]);
  return new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...typeSec, ...funcSec, ...memSec, ...expSec, ...codeSec]);
}

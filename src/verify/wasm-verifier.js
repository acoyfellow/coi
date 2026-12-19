// Pre-run WebAssembly verifier + exact-offset trap mapper (zero dependencies)

const SECTION_NAMES = {
  0: 'custom', 1: 'type', 2: 'import', 3: 'function', 4: 'table',
  5: 'memory', 6: 'global', 7: 'export', 8: 'start', 9: 'element',
  10: 'code', 11: 'data', 12: 'datacount'
};

function readULEB128(bytes, offset) {
  let result = 0, shift = 0, pos = offset;
  while (pos < bytes.length) {
    const b = bytes[pos++];
    result |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) return { value: result >>> 0, next: pos };
    shift += 7;
    if (shift > 35) throw new Error(`ULEB128 overflow at 0x${offset.toString(16)}`);
  }
  throw new Error(`Unexpected EOF reading ULEB128 at 0x${offset.toString(16)}`);
}

function hexSlice(bytes, offset, radius = 8) {
  const start = Math.max(0, offset - radius);
  const end = Math.min(bytes.length, offset + radius);
  return Array.from(bytes.slice(start, end))
    .map((b, i) => {
      const hex = b.toString(16).padStart(2, '0');
      return start + i === offset ? `[${hex}]` : hex;
    })
    .join(' ');
}

export function parseWasmSections(bytes) {
  const sections = [];
  if (bytes.length < 8) {
    return { ok: false, error: 'Binary shorter than 8-byte Wasm header', offset: 0, sections };
  }
  const magic = [bytes[0], bytes[1], bytes[2], bytes[3]];
  if (magic[0] !== 0x00 || magic[1] !== 0x61 || magic[2] !== 0x73 || magic[3] !== 0x6d) {
    return { ok: false, error: 'Invalid Wasm magic header (expected 00 61 73 6d)', offset: 0, hex: hexSlice(bytes, 0), sections };
  }
  let pos = 8;
  while (pos < bytes.length) {
    const secStart = pos;
    const id = bytes[pos++];
    let lenInfo;
    try {
      lenInfo = readULEB128(bytes, pos);
    } catch (e) {
      return { ok: false, error: e.message, offset: secStart, hex: hexSlice(bytes, secStart), sections };
    }
    const payloadStart = lenInfo.next;
    const payloadEnd = payloadStart + lenInfo.value;
    if (payloadEnd > bytes.length) {
      return {
        ok: false,
        error: `Section ${SECTION_NAMES[id] || id} overruns EOF (${payloadEnd} > ${bytes.length})`,
        offset: secStart,
        hex: hexSlice(bytes, secStart),
        sections
      };
    }
    sections.push({
      id,
      name: SECTION_NAMES[id] || `unknown(${id})`,
      start: secStart,
      payloadStart,
      end: payloadEnd,
      size: lenInfo.value
    });
    pos = payloadEnd;
  }
  return { ok: true, sections };
}

export function mapOffsetToSection(bytes, offset) {
  const parsed = parseWasmSections(bytes);
  const sec = parsed.sections.find(s => offset >= s.start && offset < s.end);
  return {
    offset,
    hexOffset: `0x${offset.toString(16)}`,
    section: sec ? sec.name : (offset < 8 ? 'header' : 'unknown'),
    sectionRelative: sec ? offset - sec.payloadStart : offset,
    hexWindow: hexSlice(bytes, offset)
  };
}

const EXTERNAL_KINDS = ['function', 'table', 'memory', 'global', 'tag'];

function readName(bytes, pos) {
  const len = readULEB128(bytes, pos);
  const start = len.next;
  const end = start + len.value;
  return { value: new TextDecoder().decode(bytes.subarray(start, end)), next: end };
}

function skipLimits(bytes, pos) {
  const flags = bytes[pos++];
  pos = readULEB128(bytes, pos).next;
  if (flags & 1) pos = readULEB128(bytes, pos).next;
  return pos;
}

export function readImports(bytes, sections) {
  const sec = sections.find(s => s.id === 2);
  if (!sec) return [];
  const out = [];
  const count = readULEB128(bytes, sec.payloadStart);
  let p = count.next;
  for (let i = 0; i < count.value; i++) {
    const mod = readName(bytes, p); p = mod.next;
    const name = readName(bytes, p); p = name.next;
    const kindByte = bytes[p++];
    if (kindByte === 0) p = readULEB128(bytes, p).next;          // func: typeidx
    else if (kindByte === 1) { p += 1; p = skipLimits(bytes, p); } // table: reftype + limits
    else if (kindByte === 2) p = skipLimits(bytes, p);           // memory: limits
    else if (kindByte === 3) p += 2;                             // global: valtype + mut
    else if (kindByte === 4) { p += 1; p = readULEB128(bytes, p).next; } // tag
    out.push({ module: mod.value, name: name.value, kind: EXTERNAL_KINDS[kindByte] || `unknown(${kindByte})` });
  }
  return out;
}

export function readExports(bytes, sections) {
  const sec = sections.find(s => s.id === 7);
  if (!sec) return [];
  const out = [];
  const count = readULEB128(bytes, sec.payloadStart);
  let p = count.next;
  for (let i = 0; i < count.value; i++) {
    const name = readName(bytes, p); p = name.next;
    const kindByte = bytes[p++];
    p = readULEB128(bytes, p).next;
    out.push({ name: name.value, kind: EXTERNAL_KINDS[kindByte] || `unknown(${kindByte})` });
  }
  return out;
}

// Fallback fault locator for runtimes that cannot compile Wasm (Cloudflare Workers).
// Walks each function body in the code section and returns the first byte that is not
// a known core-MVP opcode. Returns null if no unknown opcode is found.
const NO_IMM = new Set([0x00, 0x01, 0x05, 0x0b, 0x0f, 0x1a, 0x1b, 0xd1]);
function readSLEB(bytes, pos) {
  while (pos < bytes.length && (bytes[pos] & 0x80)) pos++;
  return pos + 1;
}
export function scanCodeSection(bytes, sections) {
  const sec = sections.find(s => s.id === 10);
  if (!sec) return null;
  const count = readULEB128(bytes, sec.payloadStart);
  let p = count.next;
  for (let f = 0; f < count.value; f++) {
    const size = readULEB128(bytes, p);
    const bodyEnd = size.next + size.value;
    p = size.next;
    const groups = readULEB128(bytes, p); p = groups.next;
    for (let g = 0; g < groups.value; g++) { p = readULEB128(bytes, p).next; p += 1; }
    while (p < bodyEnd) {
      const at = p;
      const op = bytes[p++];
      if (NO_IMM.has(op) || (op >= 0x45 && op <= 0xc4)) continue;
      if (op >= 0x02 && op <= 0x04) { const bt = bytes[p]; p = (bt === 0x40 || (bt >= 0x6f && bt <= 0x7f)) ? p + 1 : readSLEB(bytes, p); continue; }
      if (op === 0x0c || op === 0x0d || op === 0x10 || (op >= 0x20 && op <= 0x26) || op === 0xd2) { p = readULEB128(bytes, p).next; continue; }
      if (op === 0x0e) { const n = readULEB128(bytes, p); p = n.next; for (let i = 0; i <= n.value; i++) p = readULEB128(bytes, p).next; continue; }
      if (op === 0x11) { p = readULEB128(bytes, p).next; p = readULEB128(bytes, p).next; continue; }
      if (op === 0x1c) { const n = readULEB128(bytes, p); p = n.next + n.value; continue; }
      if (op >= 0x28 && op <= 0x3e) { p = readULEB128(bytes, p).next; p = readULEB128(bytes, p).next; continue; }
      if (op === 0x3f || op === 0x40 || op === 0xd0) { p += 1; continue; }
      if (op === 0x41 || op === 0x42) { p = readSLEB(bytes, p); continue; }
      if (op === 0x43) { p += 4; continue; }
      if (op === 0x44) { p += 8; continue; }
      if (op === 0xfc || op === 0xfd) return null; // prefixed ops: not modelled, cannot locate
      return { offset: at, message: `unknown opcode 0x${op.toString(16).padStart(2, '0')} in function ${f}` };
    }
    p = bodyEnd;
  }
  return null;
}

export function verifyWasmKernel(bytes, opts = {}) {
  const {
    maxBytes = 8192,
    allowedImports = [],
    maxMemoryPages = 4,
    requiredExports = []
  } = opts;

  const violations = [];
  if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);

  if (bytes.length > maxBytes) {
    violations.push({
      code: 'SIZE_BUDGET_EXCEEDED',
      message: `Kernel is ${bytes.length} bytes (max ${maxBytes})`,
      location: { offset: bytes.length, hexOffset: `0x${bytes.length.toString(16)}`, section: 'binary' }
    });
  }

  const parsed = parseWasmSections(bytes);
  if (!parsed.ok) {
    violations.push({
      code: 'MALFORMED_SECTION',
      message: parsed.error,
      location: { offset: parsed.offset, hexOffset: `0x${parsed.offset.toString(16)}`, section: 'header/section', hexWindow: parsed.hex }
    });
    return { ok: false, sizeBytes: bytes.length, violations, sections: parsed.sections };
  }

  // Check native WebAssembly.validate() and extract exact offset if invalid
  if (!WebAssembly.validate(bytes)) {
    let detail = 'WebAssembly.validate() returned false';
    let offset = null;
    let source = 'engine';
    let relativeOffset = null;
    try {
      new WebAssembly.Module(bytes);
    } catch (err) {
      const msg = String(err.message || err);
      // Cloudflare Workers disallow runtime Wasm codegen, so the engine gives no offset there.
      if (!/disallowed/i.test(msg)) detail = msg;
      // V8 reports a module-absolute offset as "@+N". JavaScriptCore reports "at byte N",
      // which is relative to the failing function body, so it is only a last resort.
      const v8 = msg.match(/@\+(\d+)/);
      const jsc = msg.match(/at\s+byte\s+(\d+)/i);
      if (v8) offset = Number(v8[1]);
      else if (jsc) relativeOffset = Number(jsc[1]);
    }
    if (offset === null) {
      const scan = scanCodeSection(bytes, parsed.sections);
      if (scan) {
        source = 'opcode-scan';
        offset = scan.offset;
        detail += `; ${scan.message}`;
      } else {
        source = relativeOffset !== null ? 'engine-relative' : 'unlocated';
        offset = relativeOffset ?? 0;
      }
    }
    violations.push({
      code: 'WASM_VALIDATION_FAILED',
      message: detail,
      location: { ...mapOffsetToSection(bytes, offset), source }
    });
    return { ok: false, sizeBytes: bytes.length, violations, sections: parsed.sections };
  }

  // Static import/export extraction (no WebAssembly.Module compile), so the
  // verifier also runs inside Cloudflare Workers where runtime Wasm codegen is disallowed.
  const imports = readImports(bytes, parsed.sections);
  const exportsList = readExports(bytes, parsed.sections);

  for (const imp of imports) {
    const key = `${imp.module}.${imp.name}`;
    if (!allowedImports.includes(key)) {
      const impSec = parsed.sections.find(s => s.id === 2);
      violations.push({
        code: 'FORBIDDEN_IMPORT',
        message: `Import "${key}" (${imp.kind}) is not in allowedImports`,
        location: mapOffsetToSection(bytes, impSec ? impSec.start : 0)
      });
    }
  }

  // Inspect memory section (id 5) for initial/max pages
  const memSec = parsed.sections.find(s => s.id === 5);
  if (memSec) {
    const countInfo = readULEB128(bytes, memSec.payloadStart);
    let p = countInfo.next;
    for (let i = 0; i < countInfo.value; i++) {
      const flags = bytes[p++];
      const minInfo = readULEB128(bytes, p);
      p = minInfo.next;
      let maxPages = minInfo.value;
      if (flags & 1) {
        const maxInfo = readULEB128(bytes, p);
        p = maxInfo.next;
        maxPages = maxInfo.value;
      }
      if (minInfo.value > maxMemoryPages || maxPages > maxMemoryPages) {
        violations.push({
          code: 'MEMORY_BUDGET_EXCEEDED',
          message: `Memory pages (${minInfo.value}..${maxPages}) exceed maxMemoryPages (${maxMemoryPages})`,
          location: mapOffsetToSection(bytes, memSec.start)
        });
      }
    }
  }

  const exportNames = new Set(exportsList.map(e => e.name));
  for (const req of requiredExports) {
    if (!exportNames.has(req)) {
      const expSec = parsed.sections.find(s => s.id === 7);
      violations.push({
        code: 'MISSING_EXPORT',
        message: `Required export "${req}" not found`,
        location: mapOffsetToSection(bytes, expSec ? expSec.start : 0)
      });
    }
  }

  return {
    ok: violations.length === 0,
    sizeBytes: bytes.length,
    imports: imports.map(i => `${i.module}.${i.name}`),
    exports: exportsList.map(e => `${e.name}:${e.kind}`),
    sections: parsed.sections,
    violations
  };
}

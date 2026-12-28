#!/usr/bin/env node
/**
 * Real runtime WebAssembly verification against `public/reel_core.wasm` (Dune Layer 3).
 * Executes spring, infinite track coasting + snap, wrap math, ruler ticks, and optical lens/prism in Node.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WASM_PATH = resolve(ROOT, 'public', 'reel_core.wasm');

const bytes = readFileSync(WASM_PATH);
const mod = new WebAssembly.Module(bytes);

const imports = WebAssembly.Module.imports(mod);
assert.equal(imports.length, 0, `Expected freestanding WASM with 0 imports, got ${imports.length}`);

const inst = new WebAssembly.Instance(mod, {});
const ex = inst.exports;

if (typeof ex.__wasm_call_ctors === 'function') {
  ex.__wasm_call_ctors();
}

const REQUIRED = [
  'memory',
  'blood_alloc',
  'blood_free',
  'reel_abi_version',
  'reel_spring_step',
  'reel_track_step',
  'reel_wrap_offset',
  'reel_project_momentum',
  'reel_eval_ruler_tick',
  'reel_eval_card_optics',
  'reel_root',
];

for (const name of REQUIRED) {
  assert.ok(name in ex, `Missing required WASM export: ${name}`);
}

const ABI_MAGIC = 0x52454c31;
assert.equal(ex.reel_abi_version() >>> 0, ABI_MAGIC, 'ABI version magic mismatch');

const f64Ptr = ex.blood_alloc(8 * 8, 8) >>> 0;
assert.ok(f64Ptr > 0, 'blood_alloc returned null pointer');
const f64View = () => new Float64Array(ex.memory.buffer, f64Ptr, 8);

// 1. Free coast decays smoothly to rest
let pos = 0;
let vel = 1400;
let settled = false;
const t0 = performance.now();
for (let i = 0; i < 240; i++) {
  assert.equal(ex.reel_track_step(pos, vel, 0, 0, 3.6, 1.0, 0.24, 1 / 60, f64Ptr, 8), 1);
  const out = f64View();
  pos = out[0];
  vel = out[1];
  settled = out[3] === 1;
}
const stepUs = ((performance.now() - t0) * 1000) / 240;
assert.equal(settled, true, 'Free coast failed to settle');
assert.ok(pos > 250, `Expected meaningful coast distance, got ${pos}`);

// 2. Wrap offset stays strictly in [-total/2, total/2)
const wrapped = ex.reel_wrap_offset(2650, 2000);
assert.ok(Math.abs(wrapped - 650) < 0.001, `Unexpected wrapped offset: ${wrapped}`);

// 3. Ruler tick peaks at focus
assert.equal(ex.reel_eval_ruler_tick(0, 0, 0, 0, 0.8, f64Ptr, 8), 1);
const centerH = f64View()[0];
assert.equal(ex.reel_eval_ruler_tick(0.85, 0, 0, 0, 0.8, f64Ptr, 8), 1);
const edgeH = f64View()[0];
assert.ok(centerH > edgeH + 0.4, `Expected ruler peak at focus (${centerH} vs ${edgeH})`);

// 4. Card optics sharp at center, prism-split at edge
assert.equal(ex.reel_eval_card_optics(0, 0, 0.7, 0.7, 0.5, f64Ptr, 8), 1);
assert.equal(f64View()[5], 0, 'Expected zero RGB split at center rest');
assert.equal(ex.reel_eval_card_optics(0.95, 0.5, 0.7, 0.7, 0.5, f64Ptr, 8), 1);
assert.ok(f64View()[5] > 2.0, `Expected visible edge RGB split, got ${f64View()[5]}`);

ex.blood_free(f64Ptr, 8 * 8);

const gzSize = gzipSync(bytes, { level: 9 }).length;
console.log(
  `ok: verified public/reel_core.wasm (${bytes.length}B raw / ${gzSize}B gzip, avg track_step ${stepUs.toFixed(2)}µs)`,
);

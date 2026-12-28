/**
 * Canonical single boundary between React/TypeScript and `public/reel_core.wasm` (Blood).
 * Enforced by `scripts/check-architecture.mjs`: no other source file may touch WebAssembly APIs.
 */

const EXPECTED_ABI_MAGIC = 0x52454c31;

interface ReelWasmExports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors?: () => void;
  blood_alloc: (size: number, align: number) => number;
  blood_free: (ptr: number, size: number) => void;
  reel_abi_version: () => number;
  reel_spring_step: (
    pos: number,
    vel: number,
    target: number,
    dampingRatio: number,
    response: number,
    dt: number,
    outPtr: number,
    outLen: number,
  ) => number;
  reel_track_step: (
    pos: number,
    vel: number,
    targetPos: number,
    snapActive: number,
    dragPerSec: number,
    dampingRatio: number,
    response: number,
    dt: number,
    outPtr: number,
    outLen: number,
  ) => number;
  reel_wrap_offset: (rawX: number, totalWidth: number) => number;
  reel_project_momentum: (velocity: number, decelRate: number) => number;
  reel_eval_ruler_tick: (
    tickNormX: number,
    focusNormX: number,
    velocityNorm: number,
    dragActive: number,
    waveStrength: number,
    outPtr: number,
    outLen: number,
  ) => number;
  reel_eval_card_optics: (
    normX: number,
    velocityNorm: number,
    curveAmount: number,
    prismAmount: number,
    tiltAmount: number,
    outPtr: number,
    outLen: number,
  ) => number;
}

export interface SpringResult {
  pos: number;
  vel: number;
  energy: number;
  settled: boolean;
}

export interface TrackStepResult {
  pos: number;
  vel: number;
  motionEnergy: number;
  settled: boolean;
  wasmUs: number;
}

export interface RulerTickResult {
  heightRatio: number;
  opacity: number;
}

export interface CardOpticsResult {
  scale: number;
  translateY: number;
  rotateYDeg: number;
  skewXDeg: number;
  blurPx: number;
  rgbSplitPx: number;
  opacity: number;
}

function isReelExports(raw: WebAssembly.Exports): raw is WebAssembly.Exports & ReelWasmExports {
  return (
    raw.memory instanceof WebAssembly.Memory &&
    typeof raw.blood_alloc === 'function' &&
    typeof raw.blood_free === 'function' &&
    typeof raw.reel_abi_version === 'function' &&
    typeof raw.reel_spring_step === 'function' &&
    typeof raw.reel_track_step === 'function' &&
    typeof raw.reel_wrap_offset === 'function' &&
    typeof raw.reel_project_momentum === 'function' &&
    typeof raw.reel_eval_ruler_tick === 'function' &&
    typeof raw.reel_eval_card_optics === 'function'
  );
}

export class ReelCore {
  private readonly ex: ReelWasmExports;
  private readonly f64Ptr: number;
  readonly wasmByteLength: number;

  private constructor(ex: ReelWasmExports, wasmByteLength: number) {
    this.ex = ex;
    this.wasmByteLength = wasmByteLength;
    this.f64Ptr = ex.blood_alloc(8 * 8, 8) >>> 0;
    if (this.f64Ptr === 0) {
      throw new Error('Failed to allocate Blood WASM scratch buffer');
    }
  }

  static async load(url = '/reel_core.wasm'): Promise<ReelCore> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
    const bytes = await res.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    if (!isReelExports(instance.exports)) {
      throw new Error('reel_core.wasm is missing required reel_* exports');
    }
    if (typeof instance.exports.__wasm_call_ctors === 'function') {
      instance.exports.__wasm_call_ctors();
    }
    const magic = instance.exports.reel_abi_version() >>> 0;
    if (magic !== EXPECTED_ABI_MAGIC) {
      throw new Error(`reel_core.wasm ABI mismatch: expected 0x${EXPECTED_ABI_MAGIC.toString(16)}, got 0x${magic.toString(16)}`);
    }
    return new ReelCore(instance.exports, bytes.byteLength);
  }

  private f64View(): Float64Array {
    return new Float64Array(this.ex.memory.buffer, this.f64Ptr, 8);
  }

  stepSpring(
    pos: number,
    vel: number,
    target: number,
    dampingRatio: number,
    response: number,
    dt: number,
  ): SpringResult {
    const ok = this.ex.reel_spring_step(pos, vel, target, dampingRatio, response, dt, this.f64Ptr, 8);
    if (ok !== 1) return { pos: target, vel: 0, energy: 0, settled: true };
    const out = this.f64View();
    return { pos: out[0], vel: out[1], energy: out[2], settled: out[3] === 1 };
  }

  stepTrack(
    pos: number,
    vel: number,
    targetPos: number,
    snapActive: boolean,
    dragPerSec: number,
    dampingRatio: number,
    response: number,
    dt: number,
  ): TrackStepResult {
    const t0 = performance.now();
    const ok = this.ex.reel_track_step(
      pos,
      vel,
      targetPos,
      snapActive ? 1 : 0,
      dragPerSec,
      dampingRatio,
      response,
      dt,
      this.f64Ptr,
      8,
    );
    const wasmUs = (performance.now() - t0) * 1000;
    if (ok !== 1) return { pos, vel: 0, motionEnergy: 0, settled: true, wasmUs };
    const out = this.f64View();
    return {
      pos: out[0],
      vel: out[1],
      motionEnergy: out[2],
      settled: out[3] === 1,
      wasmUs,
    };
  }

  wrapOffset(rawX: number, totalWidth: number): number {
    return this.ex.reel_wrap_offset(rawX, totalWidth);
  }

  projectMomentum(velocityPxPerSec: number, decelRate = 0.996): number {
    return this.ex.reel_project_momentum(velocityPxPerSec, decelRate);
  }

  evalRulerTick(
    tickNormX: number,
    focusNormX: number,
    velocityNorm: number,
    dragActive: boolean,
    waveStrength: number,
  ): RulerTickResult {
    const ok = this.ex.reel_eval_ruler_tick(
      tickNormX,
      focusNormX,
      velocityNorm,
      dragActive ? 1 : 0,
      waveStrength,
      this.f64Ptr,
      8,
    );
    if (ok !== 1) return { heightRatio: 0.25, opacity: 0.3 };
    const out = this.f64View();
    return { heightRatio: out[0], opacity: out[1] };
  }

  evalCardOptics(
    normX: number,
    velocityNorm: number,
    curveAmount: number,
    prismAmount: number,
    tiltAmount: number,
  ): CardOpticsResult {
    const ok = this.ex.reel_eval_card_optics(
      normX,
      velocityNorm,
      curveAmount,
      prismAmount,
      tiltAmount,
      this.f64Ptr,
      8,
    );
    if (ok !== 1) {
      return {
        scale: 1,
        translateY: 0,
        rotateYDeg: 0,
        skewXDeg: 0,
        blurPx: 0,
        rgbSplitPx: 0,
        opacity: 1,
      };
    }
    const out = this.f64View();
    return {
      scale: out[0],
      translateY: out[1],
      rotateYDeg: out[2],
      skewXDeg: out[3],
      blurPx: out[4],
      rgbSplitPx: out[5],
      opacity: out[6],
    };
  }

  dispose(): void {
    this.ex.blood_free(this.f64Ptr, 8 * 8);
  }
}

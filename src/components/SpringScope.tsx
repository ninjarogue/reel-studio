import { useEffect, useRef } from 'react';
import type { ReelCore } from '../wasm/reelCore';

interface SpringScopeProps {
  core: ReelCore;
  coastDrag: number;
  dampingRatio: number;
  response: number;
  snapToCenter: boolean;
  reducedMotion: boolean;
  antiPattern: boolean;
  onReplay: () => void;
}

/**
 * Live predicted glide / snap curve powered directly by Blood WASM (`core.stepTrack`).
 */
export function SpringScope({
  core,
  coastDrag,
  dampingRatio,
  response,
  snapToCenter,
  reducedMotion,
  antiPattern,
  onReplay,
}: SpringScopeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const bouncePct = Math.max(0, Math.min(85, Math.round(((1.0 - dampingRatio) / 0.8) * 100)));
  const feelSummary = reducedMotion
    ? 'Gentle instant step'
    : antiPattern
      ? 'Dead drag · abrupt stop'
      : snapToCenter
        ? bouncePct <= 4
          ? `Magnetic snap · ${Math.round(response * 1000)}ms`
          : `Bouncy snap (${bouncePct}%) · ${Math.round(response * 1000)}ms`
        : coastDrag <= 2.4
          ? 'Long silky glide'
          : coastDrag >= 5.2
            ? 'Short crisp coast'
            : 'Balanced smooth glide';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(68, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const totalSteps = 100;
    const dt = 0.95 / totalSteps;
    const pts: number[] = [0];

    if (snapToCenter) {
      let pos = 0;
      let vel = 0;
      for (let i = 0; i < totalSteps; i++) {
        if (reducedMotion) {
          pos = Math.min(1, ((i + 1) * dt) / 0.18);
        } else if (antiPattern) {
          pos = Math.min(1, ((i + 1) * dt) / 0.55);
        } else {
          const next = core.stepSpring(pos, vel, 1.0, dampingRatio, response, dt);
          pos = next.pos;
          vel = next.vel;
        }
        pts.push(pos);
      }
    } else {
      // Simulate a flick impulse coasting smoothly to rest via Blood WASM `stepTrack`
      let pos = 0;
      let vel = 1400;
      let maxPos = 1;
      const raw: number[] = [0];
      for (let i = 0; i < totalSteps; i++) {
        const r = core.stepTrack(pos, vel, 0, false, coastDrag, dampingRatio, response, dt);
        pos = r.pos;
        vel = r.vel;
        raw.push(pos);
        if (pos > maxPos) maxPos = pos;
      }
      const normDiv = Math.max(220, maxPos);
      pts.length = 0;
      for (const v of raw) pts.push(v / normDiv);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const padX = 10;
    const yZero = h - 10;
    const yOne = 26;
    const mapY = (v: number) => yZero - v * (yZero - yOne);

    ctx.strokeStyle = 'rgba(24, 24, 27, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, yZero);
    ctx.lineTo(w - padX, yZero);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(24, 24, 27, 0.14)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(padX, yOne);
    ctx.lineTo(w - padX, yOne);
    ctx.stroke();
    ctx.setLineDash([]);

    const grad = ctx.createLinearGradient(0, yOne, 0, yZero);
    if (antiPattern) {
      grad.addColorStop(0, 'rgba(220, 38, 38, 0.14)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0.0)');
    } else {
      grad.addColorStop(0, 'rgba(24, 24, 27, 0.11)');
      grad.addColorStop(1, 'rgba(24, 24, 27, 0.0)');
    }

    const usableW = w - padX * 2;
    ctx.beginPath();
    ctx.moveTo(padX, yZero);
    for (let i = 0; i < pts.length; i++) {
      const x = padX + (i / (pts.length - 1)) * usableW;
      ctx.lineTo(x, mapY(pts[i]));
    }
    ctx.lineTo(padX + usableW, yZero);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = antiPattern ? '#dc2626' : '#18181b';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = padX + (i / (pts.length - 1)) * usableW;
      const y = mapY(pts[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = antiPattern ? '#dc2626' : '#18181b';
    ctx.beginPath();
    ctx.arc(padX, yZero, 2.75, 0, Math.PI * 2);
    ctx.arc(padX + usableW, mapY(pts[pts.length - 1]), 2.75, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }, [core, coastDrag, dampingRatio, response, snapToCenter, reducedMotion, antiPattern]);

  return (
    <div className="curve-card">
      <div className="curve-top">
        <span className="curve-summary">{feelSummary}</span>
        <button type="button" className="replay-btn" onClick={onReplay}>
          ▶ Flick
        </button>
      </div>
      <canvas ref={canvasRef} className="curve-canvas" />
    </div>
  );
}

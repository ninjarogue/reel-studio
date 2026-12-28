import type { StudioConfig } from '../studioMeta';
import type { ReelCore } from '../wasm/reelCore';

export interface MotionCaptureBundle {
  filmstripBlob: Blob;
  videoBlob: Blob | null;
  durationMs: number;
  frameCount: number;
  configSummary: string;
}

const CARD_COLORS = [
  { bg: '#16141a', fg: '#faf9f5', accent: '#a78bfa', title: 'Spatial Audio' },
  { bg: '#ffffff', fg: '#1c1917', accent: '#f97316', title: 'Interactive AI' },
  { bg: '#0f2557', fg: '#f8fafc', accent: '#60a5fa', title: 'Product Design' },
  { bg: '#ece8df', fg: '#1c1917', accent: '#10b981', title: 'Brand Systems' },
  { bg: '#131d22', fg: '#f8fafc', accent: '#2dd4bf', title: 'Motion Craft' },
];

function renderReelFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  core: ReelCore,
  config: StudioConfig,
  trackPos: number,
  vel: number,
) {
  const isDark = config.scenario === 'dark';
  ctx.fillStyle = isDark ? '#121214' : '#f6f5f1';
  ctx.fillRect(0, 0, w, h);

  const velNorm = Math.max(-1, Math.min(1, vel / 1800));
  const cardW = 152;
  const cardH = 126;
  const gap = 14;
  const step = cardW + gap;
  const totalW = step * CARD_COLORS.length;
  const cy = h * 0.5;

  // Top & bottom tick rulers
  if (config.showRulers) {
    const ticks = 48;
    for (let i = 0; i < ticks; i++) {
      const u = (i / (ticks - 1)) * 2 - 1;
      const t = core.evalRulerTick(u, 0, velNorm, Math.abs(velNorm) > 0.15, config.rulerWave);
      const x = 18 + (i / (ticks - 1)) * (w - 36);
      const th = 5 + t.heightRatio * 14;
      ctx.fillStyle = isDark
        ? `rgba(255,255,255,${t.opacity.toFixed(2)})`
        : `rgba(28,25,23,${t.opacity.toFixed(2)})`;
      ctx.fillRect(x, 42 - th, 1.2, th);
      ctx.fillRect(x, h - 42, 1.2, th);
    }
  }

  // Cards with Blood WASM wrap + optics
  CARD_COLORS.forEach((card, idx) => {
    const rawX = idx * step - trackPos;
    const wrappedX = core.wrapOffset(rawX, totalW);
    const normX = wrappedX / (w * 0.52);
    const optics = core.evalCardOptics(
      normX,
      velNorm,
      config.lensCurve,
      config.edgePrism,
      config.flickTilt,
    );
    const cx = w * 0.5 + wrappedX;

    ctx.save();
    ctx.globalAlpha = optics.opacity;
    ctx.translate(cx, cy + optics.translateY * 0.5);
    ctx.scale(optics.scale, optics.scale);

    // Subtle RGB edge prism ghost when optics.rgbSplitPx > 0.5
    if (optics.rgbSplitPx > 0.5 && !config.reducedMotion) {
      ctx.save();
      ctx.globalAlpha = optics.opacity * 0.25;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.7)';
      ctx.beginPath();
      ctx.roundRect(-cardW * 0.5 - optics.rgbSplitPx * 0.6, -cardH * 0.5, cardW, cardH, 12);
      ctx.fill();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.7)';
      ctx.beginPath();
      ctx.roundRect(-cardW * 0.5 + optics.rgbSplitPx * 0.6, -cardH * 0.5, cardW, cardH, 12);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = card.bg;
    ctx.beginPath();
    ctx.roundRect(-cardW * 0.5, -cardH * 0.5, cardW, cardH, 12);
    ctx.fill();
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(28,25,23,0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = card.accent;
    ctx.beginPath();
    ctx.arc(-cardW * 0.5 + 22, -cardH * 0.5 + 26, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = card.fg;
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText(card.title, -cardW * 0.5 + 14, cardH * 0.5 - 18);
    ctx.restore();
  });

  // Concave lens mask arcs matching backdrop
  if (config.lensCurve > 0.02) {
    const arcH = 18 * config.lensCurve;
    ctx.fillStyle = isDark ? '#121214' : '#f6f5f1';
    ctx.beginPath();
    ctx.moveTo(0, 52);
    ctx.lineTo(w, 52);
    ctx.lineTo(w, 52 + arcH * 0.2);
    ctx.quadraticCurveTo(w * 0.5, 52 + arcH * 1.4, 0, 52 + arcH * 0.2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, h - 52);
    ctx.lineTo(w, h - 52);
    ctx.lineTo(w, h - 52 - arcH * 0.2);
    ctx.quadraticCurveTo(w * 0.5, h - 52 - arcH * 1.4, 0, h - 52 - arcH * 0.2);
    ctx.closePath();
    ctx.fill();
  }
}

export async function recordMotionCapture(
  core: ReelCore,
  config: StudioConfig,
): Promise<MotionCaptureBundle> {
  const frameW = 420;
  const frameH = 260;
  const summary = `${config.snapToCenter ? 'Snap' : 'Coast'} · Lens ${Math.round(config.lensCurve * 100)}% · Prism ${Math.round(config.edgePrism * 100)}% · Drag ${config.coastDrag}`;

  // 1. 5-frame PNG Motion Filmstrip of an energetic flick
  const sampleMs = [0, 90, 210, 380, 620];
  const stripCanvas = document.createElement('canvas');
  const tileW = 240;
  const tileH = 160;
  const headerH = 26;
  stripCanvas.width = tileW * sampleMs.length;
  stripCanvas.height = tileH + headerH;
  const sCtx = stripCanvas.getContext('2d');

  if (sCtx) {
    sCtx.fillStyle = '#faf9f5';
    sCtx.fillRect(0, 0, stripCanvas.width, stripCanvas.height);

    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = frameW;
    tileCanvas.height = frameH;
    const tCtx = tileCanvas.getContext('2d');

    if (tCtx) {
      let simMs = 0;
      let pos = 0;
      let vel = 1150;
      const target = config.snapToCenter ? 332 : 0;
      const stepMs = 5;

      sampleMs.forEach((targetMs, i) => {
        while (simMs < targetMs) {
          const next = core.stepTrack(
            pos,
            vel,
            target,
            config.snapToCenter,
            config.coastDrag,
            config.dampingRatio,
            config.response,
            stepMs / 1000,
          );
          pos = next.pos;
          vel = next.vel;
          simMs += stepMs;
        }
        renderReelFrame(tCtx, frameW, frameH, core, config, pos, vel);
        const ox = i * tileW;
        sCtx.drawImage(tileCanvas, 0, 0, frameW, frameH, ox, headerH, tileW, tileH);

        sCtx.fillStyle = '#18181b';
        sCtx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        sCtx.fillText(`${targetMs}ms · v ${Math.round(vel)}`, ox + 10, 17);

        if (i > 0) {
          sCtx.fillStyle = 'rgba(24, 24, 27, 0.1)';
          sCtx.fillRect(ox, 0, 1, stripCanvas.height);
        }
      });
    }
  }

  const filmstripBlob = await new Promise<Blob>((resolve, reject) => {
    stripCanvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode filmstrip PNG'));
    }, 'image/png');
  });

  // 2. 60fps WebM motion clip (~980ms)
  let videoBlob: Blob | null = null;
  if (typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function') {
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';

    if (mimeType) {
      const recCanvas = document.createElement('canvas');
      recCanvas.width = frameW;
      recCanvas.height = frameH;
      const rCtx = recCanvas.getContext('2d');
      if (rCtx) {
        const stream = recCanvas.captureStream(60);
        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 1_200_000,
        });
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        const stopped = new Promise<Blob>((resolve) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
        });

        recorder.start();
        let pos = 0;
        let vel = 1250;
        const target = config.snapToCenter ? 332 : 0;
        const totalDurationMs = 980;
        const startTs = performance.now();
        let lastTs = startTs;

        await new Promise<void>((resolve) => {
          const drawLoop = (now: number) => {
            const elapsed = now - startTs;
            const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000)) * config.slowMo;
            lastTs = now;
            const next = core.stepTrack(
              pos,
              vel,
              target,
              config.snapToCenter,
              config.coastDrag,
              config.dampingRatio,
              config.response,
              dt,
            );
            pos = next.pos;
            vel = next.vel;
            renderReelFrame(rCtx, frameW, frameH, core, config, pos, vel);
            if (elapsed < totalDurationMs) requestAnimationFrame(drawLoop);
            else resolve();
          };
          requestAnimationFrame(drawLoop);
        });

        recorder.stop();
        videoBlob = await stopped;
      }
    }
  }

  return {
    filmstripBlob,
    videoBlob,
    durationMs: 980,
    frameCount: sampleMs.length,
    configSummary: summary,
  };
}

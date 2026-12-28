import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSlidesForScenario, type ReelSlide } from '../data/reelSlides';
import type { StudioConfig } from '../studioMeta';
import type { ReelCore } from '../wasm/reelCore';

interface ReelCarouselProps {
  core: ReelCore;
  config: StudioConfig;
  zoom: number;
  replaySignal: number;
  onStateChange: (stateLabel: string) => void;
  onActionFired: (label: string, mode: string) => void;
  onFirstInteract: () => void;
}

const CARD_GAP = 16;
const RULER_TICKS = 96;

interface SlideLayout {
  slide: ReelSlide;
  width: number;
  centerX: number;
}

function drawRulerCanvas(
  canvas: HTMLCanvasElement | null,
  core: ReelCore,
  focusNormX: number,
  velNorm: number,
  dragging: boolean,
  waveStrength: number,
  isDark: boolean,
  flipped: boolean,
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(200, Math.round(rect.width));
  const h = Math.max(22, Math.round(rect.height));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const padX = 24;
  const usableW = w - padX * 2;
  const maxTickH = h - 4;

  for (let i = 0; i < RULER_TICKS; i++) {
    const u = (i / (RULER_TICKS - 1)) * 2 - 1; // -1..1
    const res = core.evalRulerTick(u, focusNormX, velNorm, dragging, waveStrength);
    const x = padX + (i / (RULER_TICKS - 1)) * usableW;
    const tickH = Math.max(4, res.heightRatio * maxTickH);
    const y = flipped ? 2 : h - 2 - tickH;

    ctx.fillStyle = isDark
      ? `rgba(250, 249, 245, ${res.opacity.toFixed(3)})`
      : `rgba(28, 25, 23, ${res.opacity.toFixed(3)})`;
    ctx.fillRect(Math.round(x) + 0.5, y, 1, tickH);
  }

  ctx.restore();
}

export function ReelCarousel({
  core,
  config,
  zoom,
  replaySignal,
  onStateChange,
  onActionFired,
  onFirstInteract,
}: ReelCarouselProps) {
  const slides = useMemo(() => getSlidesForScenario(config.scenario), [config.scenario]);
  const isTouch = config.scenario === 'touch';
  const isDark = config.scenario === 'dark';

  // Compute variable-width slide layout centers and total seamless loop length
  const layout = useMemo(() => {
    const items: SlideLayout[] = [];
    let cursor = 0;
    for (const s of slides) {
      const w = isTouch ? Math.round(s.width * 1.06) : s.width;
      items.push({ slide: s, width: w, centerX: cursor + w * 0.5 });
      cursor += w + CARD_GAP;
    }
    const totalWidth = cursor;
    // Shift so slide 0 starts centered at x = 0
    const offset0 = items[0]?.centerX ?? 0;
    for (const item of items) {
      item.centerX -= offset0;
    }
    return { items, totalWidth };
  }, [slides, isTouch]);

  const [focusedIdx, setFocusedIdx] = useState(0);
  const [draggingUi, setDraggingUi] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const topRulerRef = useRef<HTMLCanvasElement | null>(null);
  const bottomRulerRef = useRef<HTMLCanvasElement | null>(null);

  // Mutable 60fps physics state (zero React state thrashing per frame)
  const physRef = useRef({
    pos: 0,
    vel: 0,
    snapActive: false,
    snapTarget: 0,
    dragging: false,
    pointerId: -1,
    dragStartX: 0,
    dragLastX: 0,
    dragLastTs: 0,
    dragMovedPx: 0,
    hoverNormX: 0,
    hovering: false,
    focusedIdx: 0,
  });

  const configRef = useRef(config);
  configRef.current = config;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const glideToIndex = useCallback(
    (targetIdx: number) => {
      const { items, totalWidth } = layoutRef.current;
      const safeIdx = ((targetIdx % items.length) + items.length) % items.length;
      const targetCenter = items[safeIdx].centerX;
      // Find shortest signed path on the infinite loop from current pos -> targetCenter
      const p = physRef.current;
      const delta = core.wrapOffset(targetCenter - p.pos, totalWidth);
      p.snapActive = true;
      p.snapTarget = p.pos + delta;
      if (configRef.current.reducedMotion || configRef.current.antiPattern) {
        p.pos = p.snapTarget;
        p.vel = 0;
        p.snapActive = false;
      }
      onFirstInteract();
    },
    [core, onFirstInteract],
  );

  // Programmatic flick when user hits Replay / Flick or switches presets
  useEffect(() => {
    if (replaySignal === 0) return;
    const p = physRef.current;
    if (configRef.current.reducedMotion) return;
    if (configRef.current.snapToCenter) {
      glideToIndex(p.focusedIdx + 1);
    } else {
      p.snapActive = false;
      p.vel = configRef.current.antiPattern ? 160 : 1450;
    }
  }, [replaySignal, glideToIndex]);

  // Keyboard ArrowLeft / ArrowRight navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        glideToIndex(physRef.current.focusedIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        glideToIndex(physRef.current.focusedIdx - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [glideToIndex]);

  // Smooth horizontal trackpad swipe or Shift+wheel scrolls the reel directly
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const isHorizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.1;
      const isShiftWheel = e.shiftKey && Math.abs(e.deltaY) > 0.5;
      if (!isHorizontal && !isShiftWheel) return;
      e.preventDefault();
      e.stopPropagation();
      onFirstInteract();
      const rawDelta = isHorizontal ? e.deltaX : e.deltaY;
      const p = physRef.current;
      p.snapActive = false;
      const stepDelta = rawDelta / Math.max(0.5, zoomRef.current);
      p.pos += stepDelta;
      p.vel = configRef.current.antiPattern ? 0 : Math.max(-2400, Math.min(2400, stepDelta * 14));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onFirstInteract]);

  // Main 60fps Blood WASM physics + optical lens + reactive ruler loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const cfg = configRef.current;
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000)) * cfg.slowMo;
      lastTs = now;

      const p = physRef.current;
      const { items, totalWidth } = layoutRef.current;

      if (!p.dragging) {
        if (cfg.antiPattern && !p.snapActive) {
          p.vel = 0;
        } else {
          const res = core.stepTrack(
            p.pos,
            p.vel,
            p.snapTarget,
            p.snapActive,
            cfg.coastDrag,
            cfg.dampingRatio,
            cfg.response,
            dt,
          );
          p.pos = res.pos;
          p.vel = res.vel;
          if (res.settled) {
            p.snapActive = false;
          }
        }
      }

      // Compute viewport width in logical stage pixels
      const stageW = (stageRef.current?.clientWidth || window.innerWidth) / Math.max(0.5, zoomRef.current);
      const halfSpan = Math.max(380, stageW * 0.52);
      const velNorm = cfg.reducedMotion ? 0 : Math.max(-1, Math.min(1, p.vel / 1900));

      let bestIdx = 0;
      let bestDist = Infinity;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const wrappedX = core.wrapOffset(item.centerX - p.pos, totalWidth);
        const absDist = Math.abs(wrappedX);
        if (absDist < bestDist) {
          bestDist = absDist;
          bestIdx = i;
        }

        const cardEl = cardRefs.current[i];
        if (!cardEl) continue;

        const normX = wrappedX / halfSpan;
        const optics = cfg.reducedMotion
          ? {
              scale: 1,
              translateY: 0,
              rotateYDeg: 0,
              skewXDeg: 0,
              blurPx: 0,
              rgbSplitPx: 0,
              opacity: 1,
            }
          : core.evalCardOptics(normX, velNorm, cfg.lensCurve, cfg.edgePrism, cfg.flickTilt);

        cardEl.style.transform = `translate3d(${wrappedX.toFixed(2)}px, ${optics.translateY.toFixed(2)}px, 0) scale(${optics.scale.toFixed(4)}) perspective(1200px) rotateY(${optics.rotateYDeg.toFixed(2)}deg) skewX(${optics.skewXDeg.toFixed(2)}deg)`;
        cardEl.style.opacity = optics.opacity.toFixed(3);
        cardEl.style.filter = optics.blurPx > 0.15 ? `blur(${optics.blurPx.toFixed(2)}px)` : '';
        cardEl.style.setProperty('--prism-x', `${optics.rgbSplitPx.toFixed(2)}px`);
        cardEl.style.setProperty(
          '--prism-op',
          optics.rgbSplitPx > 0.35 ? Math.min(0.68, optics.rgbSplitPx / 10).toFixed(3) : '0',
        );
        cardEl.style.zIndex = String(Math.round(50 - Math.min(45, Math.abs(normX) * 30)));
      }

      if (bestIdx !== p.focusedIdx) {
        p.focusedIdx = bestIdx;
        setFocusedIdx(bestIdx);
        onStateChange(`SLIDE ${bestIdx + 1}/${items.length} · ${items[bestIdx].slide.category}`);
      }

      // Draw animated top & bottom tick-mark rulers
      if (cfg.showRulers) {
        const focusX = p.hovering ? p.hoverNormX : 0;
        const dark = cfg.scenario === 'dark';
        drawRulerCanvas(
          topRulerRef.current,
          core,
          focusX,
          velNorm,
          p.dragging,
          cfg.reducedMotion ? 0 : cfg.rulerWave,
          dark,
          false,
        );
        drawRulerCanvas(
          bottomRulerRef.current,
          core,
          focusX,
          velNorm,
          p.dragging,
          cfg.reducedMotion ? 0 : cfg.rulerWave,
          dark,
          true,
        );
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [core, onStateChange]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const p = physRef.current;
    p.dragging = true;
    p.snapActive = false;
    p.pointerId = e.pointerId;
    p.dragStartX = e.clientX;
    p.dragLastX = e.clientX;
    p.dragLastTs = performance.now();
    p.dragMovedPx = 0;
    p.vel = 0;
    setDraggingUi(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    onFirstInteract();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0) {
      p.hoverNormX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      p.hovering = true;
    }

    if (!p.dragging || e.pointerId !== p.pointerId) return;
    const now = performance.now();
    const dxScreen = e.clientX - p.dragLastX;
    const dt = Math.max(0.004, (now - p.dragLastTs) / 1000);
    const dxLogical = dxScreen / Math.max(0.5, zoomRef.current);

    p.dragMovedPx += Math.abs(dxScreen);
    p.pos -= dxLogical;

    // Smoothed pointer velocity for clean flick release
    const instantVel = -dxLogical / dt;
    p.vel = p.vel * 0.5 + instantVel * 0.5;
    p.dragLastX = e.clientX;
    p.dragLastTs = now;
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging || e.pointerId !== p.pointerId) return;
    p.dragging = false;
    setDraggingUi(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    // If pointer paused >70ms before lift, zero out flick velocity (Apple touch rule)
    if (performance.now() - p.dragLastTs > 70 || configRef.current.antiPattern) {
      p.vel = 0;
    }

    if (configRef.current.snapToCenter) {
      const { items, totalWidth } = layoutRef.current;
      const projected = p.pos + core.projectMomentum(p.vel, 0.9955);
      // Find nearest slide center to projected landing spot
      let bestDelta = Infinity;
      for (const item of items) {
        const d = core.wrapOffset(item.centerX - projected, totalWidth);
        if (Math.abs(d) < Math.abs(bestDelta)) {
          bestDelta = d;
        }
      }
      p.snapActive = true;
      p.snapTarget = projected + bestDelta;
    }
  };

  const prevIdx = (focusedIdx - 1 + slides.length) % slides.length;
  const nextIdx = (focusedIdx + 1) % slides.length;
  const activeSlide = slides[focusedIdx] ?? slides[0];
  const arcDepth = Math.round(config.lensCurve * 26);

  return (
    <main
      ref={stageRef}
      className={`stage reel-stage ${isDark ? 'is-dark' : ''}`}
    >
      <div className="stage-zoom-layer" style={{ transform: `scale(${zoom})` }}>
        <div className="reel-assembly">
          {/* Editorial 3-position Category Strip (like AWSMD #turning, but actually clickable!) */}
          <div
            className="reel-category-strip"
            data-studio-part="category-strip"
            data-studio-file="src/specimen/ReelCarousel.tsx"
            data-studio-label="Category Strip"
          >
            <button
              type="button"
              className={`reel-cat-side ${isTouch ? 'is-touch' : ''}`}
              onClick={() => glideToIndex(prevIdx)}
            >
              {slides[prevIdx].category}
            </button>
            <div className="reel-cat-active" key={activeSlide.id}>
              {activeSlide.category}
            </div>
            <button
              type="button"
              className={`reel-cat-side ${isTouch ? 'is-touch' : ''}`}
              onClick={() => glideToIndex(nextIdx)}
            >
              {slides[nextIdx].category}
            </button>
          </div>

          {/* Top Animated Tick-Mark Ruler */}
          {config.showRulers && (
            <div
              className="reel-ruler-wrap"
              data-studio-part="top-ruler"
              data-studio-file="src/specimen/ReelCarousel.tsx"
              data-studio-label="Top Tick Ruler"
            >
              <canvas ref={topRulerRef} className="reel-ruler-canvas" />
            </div>
          )}

          {/* Main Infinite Drag Viewport with Concave Optical Lens Mask */}
          <div
            className={`reel-viewport ${draggingUi ? 'is-dragging' : ''} ${isTouch ? 'is-touch' : ''}`}
            data-studio-part="reel-track"
            data-studio-file="src/specimen/ReelCarousel.tsx"
            data-studio-label="Infinite Reel Track"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onPointerLeave={() => {
              physRef.current.hovering = false;
            }}
          >
            <div className="reel-track-origin">
              {layout.items.map((item, idx) => (
                <div
                  key={item.slide.id}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  className={`reel-card theme-${item.slide.theme} ${
                    config.reducedTransparency ? 'is-solid' : ''
                  } ${idx === focusedIdx ? 'is-focused' : ''}`}
                  style={{ width: `${item.width}px`, marginLeft: `${-item.width * 0.5}px` }}
                  data-studio-part={`reel-card:${item.slide.id}`}
                  data-studio-file="src/specimen/ReelCarousel.tsx"
                  data-studio-label={`Slide: ${item.slide.category}`}
                  dir={item.slide.rtl ? 'rtl' : undefined}
                  onClick={() => {
                    if (physRef.current.dragMovedPx < 6 && idx !== focusedIdx) {
                      glideToIndex(idx);
                    }
                  }}
                >
                  {/* Chromatic RGB prism edge dispersion overlays (0 opacity at center rest) */}
                  <span className="reel-prism-red" aria-hidden="true" />
                  <span className="reel-prism-cyan" aria-hidden="true" />

                  <div className="reel-card-inner">
                    <div className="reel-card-top">
                      <span className="reel-card-index">0{idx + 1}</span>
                      <span
                        className="reel-card-pill"
                        style={{
                          borderColor: item.slide.accentSoft,
                          color: item.slide.accent,
                        }}
                      >
                        {item.slide.category}
                      </span>
                    </div>

                    <div className="reel-card-art" aria-hidden="true">
                      <SlideArtwork theme={item.slide.theme} accent={item.slide.accent} />
                    </div>

                    <div className="reel-card-foot">
                      <div className="reel-card-copy">
                        <h3>{item.slide.title}</h3>
                        <p>{item.slide.subtitle}</p>
                      </div>
                      <div className="reel-card-metric">
                        <strong>{item.slide.metric}</strong>
                        <span>{item.slide.metricLabel}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Concave Top & Bottom Optical Lens Aperture Curves */}
            {arcDepth > 0 && (
              <>
                <svg
                  className="lens-arc lens-arc-top"
                  viewBox={`0 0 1200 ${arcDepth + 6}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d={`M0,0 L1200,0 L1200,2 Q600,${arcDepth * 2 + 2} 0,2 Z`}
                    fill="var(--stage-bg-solid)"
                  />
                </svg>
                <svg
                  className="lens-arc lens-arc-bottom"
                  viewBox={`0 0 1200 ${arcDepth + 6}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d={`M0,${arcDepth + 6} L1200,${arcDepth + 6} L1200,${arcDepth + 4} Q600,${4 - arcDepth} 0,${arcDepth + 4} Z`}
                    fill="var(--stage-bg-solid)"
                  />
                </svg>
              </>
            )}

            {/* Soft Edge Vignettes */}
            <div className="reel-edge-fade reel-edge-left" aria-hidden="true" />
            <div className="reel-edge-fade reel-edge-right" aria-hidden="true" />
          </div>

          {/* Bottom Animated Tick-Mark Ruler */}
          {config.showRulers && (
            <div
              className="reel-ruler-wrap"
              data-studio-part="bottom-ruler"
              data-studio-file="src/specimen/ReelCarousel.tsx"
              data-studio-label="Bottom Tick Ruler"
            >
              <canvas ref={bottomRulerRef} className="reel-ruler-canvas" />
            </div>
          )}

          {/* Focused Slide Caption + [ + ] Action (AWSMD Hero style — interactive!) */}
          <div
            className="reel-focus-bar"
            data-studio-part="focus-caption"
            data-studio-file="src/specimen/ReelCarousel.tsx"
            data-studio-label="Focus Caption"
          >
            <span className="reel-focus-count">
              0{focusedIdx + 1} / 0{slides.length}
            </span>
            <span className="reel-focus-title">{activeSlide.title}</span>
            <button
              type="button"
              className="reel-focus-plus"
              onClick={() => {
                onFirstInteract();
                onActionFired(activeSlide.title, activeSlide.category);
              }}
              aria-label={`Inspect ${activeSlide.title}`}
            >
              [ + ]
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

function SlideArtwork({ theme, accent }: { theme: ReelSlide['theme']; accent: string }) {
  if (theme === 'obsidian') {
    return (
      <svg viewBox="0 0 360 110" className="art-svg">
        <defs>
          <radialGradient id="orb-a" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.65" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="180" cy="55" r="52" fill="url(#orb-a)" />
        {[22, 36, 52, 68].map((r, i) => (
          <circle
            key={r}
            cx="180"
            cy="55"
            r={r}
            fill="none"
            stroke={accent}
            strokeOpacity={0.55 - i * 0.11}
            strokeWidth="1.2"
          />
        ))}
        <path
          d="M64 55 Q102 22 140 55 T216 55 T296 55"
          fill="none"
          stroke="#faf9f5"
          strokeWidth="1.8"
          strokeOpacity="0.82"
        />
      </svg>
    );
  }
  if (theme === 'porcelain') {
    return (
      <svg viewBox="0 0 320 110" className="art-svg">
        <rect x="44" y="18" width="232" height="32" rx="16" fill="rgba(28,25,23,0.05)" />
        <circle cx="64" cy="34" r="6" fill={accent} />
        <rect x="80" y="30" width="126" height="8" rx="4" fill="rgba(28,25,23,0.16)" />
        <rect x="64" y="62" width="192" height="30" rx="15" fill="rgba(249,115,22,0.09)" />
        <rect x="82" y="73" width="110" height="7" rx="3.5" fill={accent} fillOpacity="0.65" />
      </svg>
    );
  }
  if (theme === 'cobalt') {
    return (
      <svg viewBox="0 0 360 110" className="art-svg">
        <path
          d="M36 90 C98 86, 132 28, 194 42 C246 54, 276 22, 326 26"
          fill="none"
          stroke={accent}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="194" cy="42" r="5.5" fill="#ffffff" />
        <circle cx="326" cy="26" r="4.5" fill={accent} />
        <line x1="36" y1="90" x2="326" y2="90" stroke="rgba(255,255,255,0.16)" strokeDasharray="3 4" />
      </svg>
    );
  }
  if (theme === 'stone') {
    return (
      <svg viewBox="0 0 320 110" className="art-svg">
        <rect x="52" y="16" width="66" height="78" rx="12" fill="rgba(28,25,23,0.07)" />
        <rect x="128" y="16" width="140" height="34" rx="10" fill={accent} fillOpacity="0.18" />
        <rect x="128" y="58" width="140" height="36" rx="10" fill="rgba(28,25,23,0.05)" />
        <circle cx="85" cy="55" r="14" fill="none" stroke="#1c1917" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 340 110" className="art-svg">
      <path
        d="M30 84 Q100 84 128 24 T224 54 T310 48"
        fill="none"
        stroke={accent}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line x1="30" y1="48" x2="310" y2="48" stroke="rgba(255,255,255,0.16)" strokeDasharray="3 4" />
      <circle cx="128" cy="24" r="4.5" fill={accent} />
      <circle cx="310" cy="48" r="4.5" fill="#faf9f5" />
    </svg>
  );
}

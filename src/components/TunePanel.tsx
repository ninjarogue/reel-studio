import { useState } from 'react';
import { SCENARIOS, type ScenarioId, type StudioConfig } from '../studioMeta';
import type { ReelCore } from '../wasm/reelCore';
import { SpringScope } from './SpringScope';

type TuneTab = 'motion' | 'optics' | 'test';

interface TunePanelProps {
  open: boolean;
  onClose: () => void;
  core: ReelCore | null;
  config: StudioConfig;
  onUpdateConfig: (patch: Partial<StudioConfig>) => void;
  onReplay: () => void;
  roomId: string;
  collabConnected: boolean;
  specimenState: string;
  wasmByteLength: number;
}

// Human-friendly Glide (0..100, right = longer silkier glide) <-> coastDrag (7.5..1.4)
function dragToGlide(drag: number): number {
  const norm = (7.5 - drag) / (7.5 - 1.4);
  return Math.max(0, Math.min(100, Math.round(norm * 100)));
}
function glideToDrag(glide: number): number {
  const d = 7.5 - (glide / 100) * (7.5 - 1.4);
  return Math.round(d * 100) / 100;
}

function dampingToBouncePct(zeta: number): number {
  return Math.max(0, Math.min(85, Math.round(((1.0 - zeta) / 0.8) * 100)));
}
function bouncePctToDamping(pct: number): number {
  return Math.round((1.0 - (pct / 100) * 0.8) * 100) / 100;
}

function responseToSpeed(resp: number): number {
  const norm = (0.55 - resp) / (0.55 - 0.14);
  return Math.max(0, Math.min(100, Math.round(norm * 100)));
}
function speedToResponse(speed: number): number {
  const resp = 0.55 - (speed / 100) * (0.55 - 0.14);
  return Math.round(resp * 100) / 100;
}

export function TunePanel({
  open,
  onClose,
  core,
  config,
  onUpdateConfig,
  onReplay,
  roomId,
  collabConnected,
  specimenState,
  wasmByteLength,
}: TunePanelProps) {
  const [tab, setTab] = useState<TuneTab>('motion');
  const [showCraft, setShowCraft] = useState(false);
  const [showEngine, setShowEngine] = useState(false);

  if (!open) return null;

  const glideVal = dragToGlide(config.coastDrag);
  const bouncePct = dampingToBouncePct(config.dampingRatio);
  const speedVal = responseToSpeed(config.response);
  const responseMs = Math.round(config.response * 1000);
  const lensPct = Math.round(config.lensCurve * 100);
  const prismPct = Math.round(config.edgePrism * 100);
  const tiltPct = Math.round(config.flickTilt * 100);
  const rulerWavePct = Math.round(config.rulerWave * 100);
  const pressSquishPct = Math.round((1 - config.pressScale) * 100);

  return (
    <aside className="tune-popover" aria-label="Tune Controls">
      <div className="tune-header">
        <div className="tune-tabs" role="tablist" aria-label="Control categories">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'motion'}
            className={`tune-tab ${tab === 'motion' ? 'is-active' : ''}`}
            onClick={() => setTab('motion')}
          >
            Motion
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'optics'}
            className={`tune-tab ${tab === 'optics' ? 'is-active' : ''}`}
            onClick={() => setTab('optics')}
          >
            Optics
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'test'}
            className={`tune-tab ${tab === 'test' ? 'is-active' : ''}`}
            onClick={() => setTab('test')}
          >
            Test
          </button>
        </div>
        <button type="button" className="tune-close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      <div className="tune-body">
        {tab === 'motion' && (
          <>
            {core && (
              <SpringScope
                core={core}
                coastDrag={config.coastDrag}
                dampingRatio={config.dampingRatio}
                response={config.response}
                snapToCenter={config.snapToCenter}
                reducedMotion={config.reducedMotion}
                antiPattern={config.antiPattern}
                onReplay={onReplay}
              />
            )}

            <div className="slider-list">
              <SweetSlider
                label="Glide"
                valueText={glideVal >= 75 ? 'Long' : glideVal <= 28 ? 'Short' : 'Silky'}
                min={0}
                max={100}
                step={2}
                value={glideVal}
                sweetStartPct={54}
                sweetWidthPct={30}
                inSweet={glideVal >= 54 && glideVal <= 84}
                leftLabel="Stops fast"
                rightLabel="Coasts far"
                hint="How far the strip glides after you flick"
                onChange={(v) => onUpdateConfig({ coastDrag: glideToDrag(v), antiPattern: false })}
                onRelease={onReplay}
              />

              <SweetSlider
                label="Snap speed"
                valueText={`${responseMs}ms`}
                min={0}
                max={100}
                step={2}
                value={speedVal}
                sweetStartPct={42}
                sweetWidthPct={34}
                inSweet={responseMs >= 240 && responseMs <= 380}
                leftLabel="Gentle"
                rightLabel="Snappy"
                hint="How briskly clicks & snap settle"
                onChange={(v) => onUpdateConfig({ response: speedToResponse(v), antiPattern: false })}
                onRelease={onReplay}
              />

              <SweetSlider
                label="Bounce"
                valueText={bouncePct === 0 ? 'None' : `${bouncePct}%`}
                min={0}
                max={85}
                step={1}
                value={bouncePct}
                sweetStartPct={0}
                sweetWidthPct={22}
                inSweet={bouncePct <= 18}
                leftLabel="Smooth"
                rightLabel="Bouncy"
                onChange={(v) =>
                  onUpdateConfig({ dampingRatio: bouncePctToDamping(v), antiPattern: false })
                }
                onRelease={onReplay}
              />

              <button
                type="button"
                className="sub-expand-btn"
                onClick={() => setShowCraft((v) => !v)}
                aria-expanded={showCraft}
              >
                <span>Emil&apos;s craft details</span>
                <span className="engine-chevron">{showCraft ? '▾' : '▸'}</span>
              </button>

              {showCraft && (
                <div className="tactile-box">
                  <SweetSlider
                    label="Flick tilt"
                    valueText={tiltPct === 0 ? 'Off' : `${tiltPct}%`}
                    min={0}
                    max={100}
                    step={5}
                    value={tiltPct}
                    sweetStartPct={30}
                    sweetWidthPct={35}
                    inSweet={tiltPct >= 30 && tiltPct <= 65}
                    hint="Subtle lean while whipping fast"
                    onChange={(v) => onUpdateConfig({ flickTilt: v / 100, antiPattern: false })}
                    onRelease={onReplay}
                  />

                  <SweetSlider
                    label="Ruler wave"
                    valueText={rulerWavePct === 0 ? 'Still' : `${rulerWavePct}%`}
                    min={0}
                    max={100}
                    step={5}
                    value={rulerWavePct}
                    sweetStartPct={55}
                    sweetWidthPct={35}
                    inSweet={rulerWavePct >= 55 && rulerWavePct <= 90}
                    hint="How much the tick ruler dips when dragging"
                    onChange={(v) => onUpdateConfig({ rulerWave: v / 100 })}
                  />

                  <SweetSlider
                    label="Press squish"
                    valueText={pressSquishPct === 0 ? 'Off' : `-${pressSquishPct}%`}
                    min={0}
                    max={7}
                    step={0.5}
                    value={pressSquishPct}
                    sweetStartPct={28}
                    sweetWidthPct={29}
                    inSweet={pressSquishPct >= 2 && pressSquishPct <= 4}
                    hint="Tactile squeeze on category pills"
                    onChange={(v) => onUpdateConfig({ pressScale: Number((1 - v / 100).toFixed(3)) })}
                  />
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'optics' && (
          <div className="slider-list">
            <SweetSlider
              label="Lens curve"
              valueText={lensPct === 0 ? 'Flat' : `${lensPct}%`}
              min={0}
              max={100}
              step={2}
              value={lensPct}
              sweetStartPct={45}
              sweetWidthPct={35}
              inSweet={lensPct >= 45 && lensPct <= 80}
              leftLabel="Flat"
              rightLabel="Curved"
              hint="Concave top & bottom lens arc along the reel"
              onChange={(v) => onUpdateConfig({ lensCurve: v / 100, antiPattern: false })}
            />

            <SweetSlider
              label="Edge prism"
              valueText={prismPct === 0 ? 'Off' : `${prismPct}%`}
              min={0}
              max={100}
              step={2}
              value={prismPct}
              sweetStartPct={45}
              sweetWidthPct={35}
              inSweet={prismPct >= 45 && prismPct <= 80}
              leftLabel="Crisp"
              rightLabel="Prism smear"
              hint="Subtle RGB split & motion smear near outer edges"
              onChange={(v) => onUpdateConfig({ edgePrism: v / 100, antiPattern: false })}
              onRelease={onReplay}
            />

            <div className="toggle-list" style={{ marginTop: 4 }}>
              <ToggleRow
                label="Snap to center"
                hint="Magnetically land on the nearest card after a flick"
                checked={config.snapToCenter}
                onChange={(v) => {
                  onUpdateConfig({ snapToCenter: v, antiPattern: false });
                  onReplay();
                }}
              />
              <ToggleRow
                label="Reactive tick rulers"
                hint="Animated top & bottom rulers that track focus"
                checked={config.showRulers}
                onChange={(v) => onUpdateConfig({ showRulers: v })}
              />
              <ToggleRow
                label="Reduce motion"
                hint="Disable tilt, prism smear, and coasting"
                checked={config.reducedMotion}
                onChange={(v) => onUpdateConfig({ reducedMotion: v })}
              />
              <ToggleRow
                label="Solid surface"
                hint="Remove glass blur for maximum card contrast"
                checked={config.reducedTransparency}
                onChange={(v) => onUpdateConfig({ reducedTransparency: v })}
              />
            </div>
          </div>
        )}

        {tab === 'test' && (
          <div className="test-cards">
            {(Object.keys(SCENARIOS) as ScenarioId[]).map((id) => (
              <button
                key={id}
                type="button"
                className={`test-card ${config.scenario === id ? 'is-active' : ''}`}
                onClick={() => onUpdateConfig({ scenario: id })}
              >
                <strong>{SCENARIOS[id].label}</strong>
                <span>{SCENARIOS[id].hint}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="engine-footer">
        <button
          type="button"
          className="engine-toggle"
          onClick={() => setShowEngine((v) => !v)}
          aria-expanded={showEngine}
        >
          <span>Engine &amp; MCP session</span>
          <span className="engine-chevron">{showEngine ? '▾' : '▸'}</span>
        </button>
        {showEngine && (
          <div className="engine-readout">
            <span>{collabConnected ? `MCP live (${roomId})` : `Room: ${roomId}`}</span>
            <span>{specimenState}</span>
            <span>{(wasmByteLength / 1024).toFixed(1)} KB</span>
          </div>
        )}
      </div>
    </aside>
  );
}

function SweetSlider({
  label,
  valueText,
  min,
  max,
  step,
  value,
  sweetStartPct,
  sweetWidthPct,
  inSweet,
  leftLabel,
  rightLabel,
  hint,
  onChange,
  onRelease,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  sweetStartPct: number;
  sweetWidthPct: number;
  inSweet: boolean;
  leftLabel?: string;
  rightLabel?: string;
  hint?: string;
  onChange: (val: number) => void;
  onRelease?: () => void;
}) {
  return (
    <label className="slider-row">
      <div className="slider-top">
        <span>{label}</span>
        <strong className={inSweet ? 'is-sweet' : ''}>
          {inSweet && <i className="sweet-dot" aria-hidden="true" />}
          {valueText}
        </strong>
      </div>
      <div className="sweet-range-wrap">
        <span
          className="sweet-band"
          style={{ left: `${sweetStartPct}%`, width: `${sweetWidthPct}%` }}
          title="Recommended sweet spot"
          aria-hidden="true"
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={onRelease}
          onKeyUp={onRelease}
        />
      </div>
      {(leftLabel || rightLabel) && (
        <div className="slider-ends">
          <span>{leftLabel}</span>
          <span>{rightLabel}</span>
        </div>
      )}
      {hint && <span className="control-hint">{hint}</span>}
    </label>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <div className="toggle-copy">
        <span className="toggle-label">{label}</span>
        <span className="control-hint">{hint}</span>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="toggle-input"
      />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
    </label>
  );
}

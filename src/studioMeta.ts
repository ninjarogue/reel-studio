export type ScenarioId = 'standard' | 'worst-case' | 'touch' | 'dark';

export type PresetId = 'silk-glide' | 'magnetic-snap' | 'heavy-cinema' | 'anti-pattern';

export const STUDIO_META = {
  id: 'reel-studio',
  name: 'Reel',
  elementSlug: 'showcase-carousel',
  elementLabel: 'Showcase Reel',
  whisperHint: 'Drag or flick anywhere · Swipe horizontally · Click a category to glide',
} as const;

export interface StudioConfig {
  preset: PresetId;
  /** Free-coast friction drag/sec (lower = longer silky glide, higher = stops sooner) */
  coastDrag: number;
  /** Snap-to-center spring dampingRatio (1.0 = smooth, 0.35 = bouncy) */
  dampingRatio: number;
  /** Snap / category-click spring response in seconds */
  response: number;
  /** Concave top/bottom optical lens curve strength (0..1) */
  lensCurve: number;
  /** Edge chromatic RGB prism split & velocity motion smear strength (0..1) */
  edgePrism: number;
  /** Subtle velocity skew/tilt during fast flicks (0..1) */
  flickTilt: number;
  /** Reactive top/bottom tick-mark ruler wave amplitude (0..1) */
  rulerWave: number;
  /** Press-down tactile feedback on interactive controls */
  pressScale: number;
  /** Whether releasing a drag magnetically snaps to the projected slide center */
  snapToCenter: boolean;
  /** Show top & bottom reactive tick-mark rulers */
  showRulers: boolean;
  /** Slow-motion multiplier (1.0 or 0.25) */
  slowMo: number;
  reducedMotion: boolean;
  reducedTransparency: boolean;
  antiPattern: boolean;
  scenario: ScenarioId;
}

export interface FeelPreset {
  id: PresetId;
  name: string;
  shortName: string;
  subtitle: string;
  patch: Partial<StudioConfig>;
}

export const FEEL_PRESETS: FeelPreset[] = [
  {
    id: 'silk-glide',
    name: 'Silk Glide',
    shortName: 'Silk',
    subtitle: 'Free coast · gentle lens curve · subtle edge prism',
    patch: {
      preset: 'silk-glide',
      coastDrag: 3.1,
      dampingRatio: 0.94,
      response: 0.34,
      lensCurve: 0.62,
      edgePrism: 0.68,
      flickTilt: 0.52,
      rulerWave: 0.8,
      pressScale: 0.97,
      snapToCenter: false,
      showRulers: true,
      antiPattern: false,
    },
  },
  {
    id: 'magnetic-snap',
    name: 'Magnetic Snap',
    shortName: 'Snap',
    subtitle: 'Momentum-projected snap · crisp spring settle · subtle curve',
    patch: {
      preset: 'magnetic-snap',
      coastDrag: 4.0,
      dampingRatio: 0.82,
      response: 0.3,
      lensCurve: 0.22,
      edgePrism: 0.35,
      flickTilt: 0.35,
      rulerWave: 0.72,
      pressScale: 0.97,
      snapToCenter: true,
      showRulers: true,
      antiPattern: false,
    },
  },
  {
    id: 'heavy-cinema',
    name: 'Heavy Cinema',
    shortName: 'Cinema',
    subtitle: 'Weighty drag · deep lens bend · vivid edge prism smear',
    patch: {
      preset: 'heavy-cinema',
      coastDrag: 1.9,
      dampingRatio: 0.7,
      response: 0.42,
      lensCurve: 0.95,
      edgePrism: 0.96,
      flickTilt: 0.85,
      rulerWave: 1.0,
      pressScale: 0.96,
      snapToCenter: false,
      showRulers: true,
      antiPattern: false,
    },
  },
  {
    id: 'anti-pattern',
    name: 'Bad UI',
    shortName: 'Bad UI',
    subtitle: 'Dead drag · zero momentum · stiff abrupt stops',
    patch: {
      preset: 'anti-pattern',
      coastDrag: 14.0,
      dampingRatio: 1.0,
      response: 0.55,
      lensCurve: 0.0,
      edgePrism: 0.0,
      flickTilt: 0.0,
      rulerWave: 0.0,
      pressScale: 1.0,
      snapToCenter: true,
      showRulers: false,
      antiPattern: true,
    },
  },
];

export const DEFAULT_STUDIO_CONFIG: StudioConfig = {
  preset: 'silk-glide',
  coastDrag: 3.1,
  dampingRatio: 0.94,
  response: 0.34,
  lensCurve: 0.62,
  edgePrism: 0.68,
  flickTilt: 0.52,
  rulerWave: 0.8,
  pressScale: 0.97,
  snapToCenter: false,
  showRulers: true,
  slowMo: 1.0,
  reducedMotion: false,
  reducedTransparency: false,
  antiPattern: false,
  scenario: 'standard',
};

export const SCENARIOS: Record<ScenarioId, { label: string; hint: string }> = {
  standard: { label: 'Editorial', hint: 'Balanced agency showcase cards' },
  'worst-case': { label: 'Long & RTL', hint: 'Overflowing headlines, RTL, emoji' },
  touch: { label: 'Touch', hint: 'Generous 44px controls & taller cards' },
  dark: { label: 'Dark stage', hint: 'Obsidian studio backdrop to test edge prism' },
};

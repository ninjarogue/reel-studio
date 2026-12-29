import type { ScenarioId } from '../studioMeta';

export interface ReelSlide {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  metric: string;
  metricLabel: string;
  width: number;
  theme: 'obsidian' | 'porcelain' | 'cobalt' | 'stone' | 'slate';
  accent: string;
  accentSoft: string;
  image: string;
  rtl?: boolean;
}

const STANDARD_SLIDES: ReelSlide[] = [
  {
    id: 'spatial-audio',
    category: 'Spatial Audio',
    title: 'Hear Beyond Words',
    subtitle: 'Adaptive acoustic landscapes tuned in real time.',
    metric: '120 Hz',
    metricLabel: 'Acoustic Lock',
    width: 470,
    theme: 'obsidian',
    accent: '#c4b5fd',
    accentSoft: 'rgba(196, 181, 253, 0.34)',
    image: '/cards/spatial-audio.webp',
  },
  {
    id: 'interactive-ai',
    category: 'Interactive AI',
    title: 'Calm Intelligence',
    subtitle: 'Interfaces that anticipate intent without noise.',
    metric: '18 ms',
    metricLabel: 'Response',
    width: 390,
    theme: 'porcelain',
    accent: '#c2410c',
    accentSoft: 'rgba(194, 65, 12, 0.24)',
    image: '/cards/interactive-ai.webp',
  },
  {
    id: 'product-design',
    category: 'Product Design',
    title: 'Crafted for Momentum',
    subtitle: 'Direct manipulation with physical weight and clarity.',
    metric: '99.4%',
    metricLabel: 'Fluid Frames',
    width: 470,
    theme: 'cobalt',
    accent: '#93c5fd',
    accentSoft: 'rgba(147, 197, 253, 0.34)',
    image: '/cards/product-design.webp',
  },
  {
    id: 'brand-systems',
    category: 'Brand Systems',
    title: 'Tactile Identity',
    subtitle: 'Typography, glass, and proportion in quiet harmony.',
    metric: '04 / 05',
    metricLabel: 'Edition',
    width: 390,
    theme: 'stone',
    accent: '#047857',
    accentSoft: 'rgba(4, 120, 87, 0.26)',
    image: '/cards/brand-systems.webp',
  },
  {
    id: 'motion-craft',
    category: 'Motion Craft',
    title: 'Physical Feel',
    subtitle: 'Blood WebAssembly springs with zero frame hitch.',
    metric: '4.8 µs',
    metricLabel: 'Physics Step',
    width: 420,
    theme: 'slate',
    accent: '#5eead4',
    accentSoft: 'rgba(94, 234, 212, 0.34)',
    image: '/cards/motion-craft.webp',
  },
];

const WORST_CASE_SLIDES: ReelSlide[] = [
  {
    ...STANDARD_SLIDES[0],
    category: 'Ultra-Long Enterprise Spatial Audio Platform',
    title: 'ExtremelyLongUnbrokenShowcaseHeadline_2026_Final_v9 ✨',
    subtitle: 'Testing overflow wrapping, multi-line captions, and optical edge clipping under worst-case strings.',
  },
  {
    ...STANDARD_SLIDES[1],
    category: 'التصميم التفاعلي',
    title: 'تجربة مستخدم سلسة للغاية',
    subtitle: 'تحقق من اتجاه النص من اليمين إلى اليسار داخل الشريط اللانهائي.',
    rtl: true,
  },
  {
    ...STANDARD_SLIDES[2],
    category: 'E-Commerce & Global Retail 🛍️',
    title: 'Checkout Flow Conversion +412.8% Across 94 Regions',
    subtitle: 'Dense numerical metrics + wide glyphs + long subtitles tested at high flick velocity.',
    metric: '1,248,900',
    metricLabel: 'Active Sessions',
  },
  {
    ...STANDARD_SLIDES[3],
    category: 'A',
    title: 'X',
    subtitle: 'Single-character extreme minimum content check.',
    metric: '0',
    metricLabel: 'Min',
  },
  {
    ...STANDARD_SLIDES[4],
    category: 'Design Engineering & Motion Systems',
    title: 'Zero-Jank Interruptible Drag + Momentum Projection',
    subtitle: 'Verifying smooth wrap-around and ruler focus alignment with uneven card widths.',
  },
];

export function getSlidesForScenario(scenario: ScenarioId): ReelSlide[] {
  if (scenario === 'worst-case') return WORST_CASE_SLIDES;
  return STANDARD_SLIDES;
}

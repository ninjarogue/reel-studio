# ELEMENT_SPEC.md — Reel Studio (Tactile Showcase Carousel)

## 1. Target Component
- **Element:** Infinite Tactile Showcase Carousel (`Reel`)
- **Core Job:** Combine silky 1:1 drag/flick inertia, animated top/bottom tick-mark focus rulers, concave optical lens framing, and subtle edge RGB prism dispersion so browsing showcase cards feels effortlessly physical.

## 2. Ergonomic & Motion Invariants
- [x] **1:1 Direct Manipulation:** Pointer dragging tracks 1:1 with pointer capture and zoom compensation; pausing >70ms before lift cancels flick velocity.
- [x] **Seamless Infinite Wrap:** Card offsets wrap symmetrically inside `[-totalWidth/2, +totalWidth/2)` via Blood WASM `reel_wrap_offset`.
- [x] **Free Coast vs. Magnetic Snap:** Toggle smoothly between viscous inertial coasting and Apple WWDC momentum-projected spring snap.
- [x] **Crisp Center, Optical Edges:** Center focused card stays 100% tack-sharp (`blur = 0`, `rgbSplit = 0`); lens curvature, subtle edge blur, and RGB chromatic dispersion activate smoothly toward edges and during fast flicks.
- [x] **Reactive Tick-Mark Rulers:** Top and bottom hairline rulers peak at pointer hover / center focus and subtly wave during active drags.
- [x] **Multi-Input Ergonomics:** Supports pointer drag, horizontal trackpad swipe / `Shift+wheel`, `ArrowLeft`/`ArrowRight`, and clicking side cards or neighboring category labels (with 6px click-vs-drag hysteresis).
- [x] **Worst-Case & Accessibility:** Handles `Long & RTL`, `Touch` (44px+ controls), `Dark stage`, and `Reduce motion`.

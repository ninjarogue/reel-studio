# FEATURE_MAP.md — Reel Studio

| Surface / Capability | Source Files | Verification |
| --- | --- | --- |
| Blood WASM Track, Ruler & Optics Core | `engine/src/spring.blood`, `engine/src/track.blood`, `engine/src/wasm_api.blood`, `public/reel_core.wasm` | `npm run test:blood && npm run verify:wasm` |
| Single WASM Bridge | `src/wasm/reelCore.ts` | `npm run check:arch` |
| Tactile Infinite Showcase Carousel | `src/specimen/ReelCarousel.tsx`, `src/data/reelSlides.ts` | `npm run build` |
| Plain-English Tune Panel & Glide Curve | `src/components/TunePanel.tsx`, `src/components/SpringScope.tsx` | `npm run build` |
| Point-and-Pin, A/B Variations & 60fps Recorder | `src/components/PinLayer.tsx`, `src/collab/motionCapture.ts`, `src/collab/useCollabRoom.ts` | `npm run build` |
| Cloudflare Durable Object + `/mcp` (8 Tools incl. `studio_pull_recipe`) | `worker/CollabRoom.ts`, `worker/mcp.ts`, `worker/index.ts` | `npx tsc -p tsconfig.worker.json --noEmit` |

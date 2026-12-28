# AGENTS.md — Reel Studio

> **Universal Agent Contract** (compatible with Antigravity, Claude Code, ChatGPT/Codex, OpenCode, and any CLI or web coding agent).

## 1. Mission
**Reel Studio** is a single-element interactive Craft Lab dedicated exclusively to one UI component: the **Tactile Infinite Showcase Carousel** (combining 1:1 drag inertia, reactive top/bottom tick-mark rulers, concave optical lens aperture curvature, and velocity-driven edge RGB prism smear).

Architecture:
1. **`engine/` (Blood -> WebAssembly):** Apple RK4 spring physics, infinite track coasting & momentum-projected snap, symmetric infinite wrap math, reactive tick-mark ruler bell curves, and optical lens + edge RGB prism dispersion compiled to `public/reel_core.wasm` (0 host imports).
2. **`src/` (Zero-Framework-UI React + TypeScript + CSS):** Serene full-bleed stage, 60fps ref-driven DOM loop via one canonical wrapper (`src/wasm/reelCore.ts`), plain-English Tune panel, Point-and-Pin, and live A/B variations bar.
3. **`worker/` (Cloudflare Worker + SQLite Durable Object + `/mcp`):** Live MCP endpoint at `https://reel-studio.ninjarogue.workers.dev/mcp` with `studio_pull_recipe` and 60fps WebM + 5-frame PNG filmstrip captures.

## 2. Commands
- `npm run test:blood` — Blood unit & property tests
- `npm run build:wasm` — Compile `public/reel_core.wasm`
- `npm run check` — Architecture lint + real Node WASM runtime verification + UI & Worker TypeScript
- `npm run check:all` — Full end-to-end verification + Vite build
- `npm run deploy` — Check & deploy live to Cloudflare Workers

## 3. Non-Negotiable Architecture Rules
- Only `src/wasm/reelCore.ts` may touch `WebAssembly` APIs.
- Zero third-party UI, carousel, or animation libraries (`swiper`, `embla-carousel`, `framer-motion`, `radix`, `tailwindcss`).
- No `transition: all` and no `as any` / `as unknown as`.

# LifeCanvas (isolated, production-ready)

Canvas-first SPA component for rendering a 2.5D flashback scene using **three.js + react-three-fiber**.

## Quickstart

- **Install**

  - `npm install`

- **Configure env**

  - Copy `.env.example` to `.env.local`
  - Set **`VITE_WS_URL`** to your backend WebSocket URL (or keep `ws://localhost:8787` for the mock server)

- **Run**

  - `npm run dev`

## Environment variables

- **`VITE_WS_URL` (required)**

  - WebSocket URL the canvas connects to at runtime.
  - If missing, the app shows an instruction screen and will not boot.

- **`VITE_AUTH_TOKEN` (optional)**

  - If provided, appended as a query param for the WS connection.

## Development convenience (optional)

If your real backend is not ready yet, you can run a local mock WebSocket server.

- `npm run dev:mock`

This expects `VITE_WS_URL=ws://localhost:8787` (see `.env.example` / `.env.local`).

This still exercises the **real runtime WS adapter** (no in-app mock data). In production you should point `VITE_WS_URL` to your real backend.

## Docs

- `docs/event-contract.md`
- `docs/backend-wiring.md`

## Repo structure

- `src/components/` UI + scene components
- `src/adapters/wsAdapter.ts` typed WS adapter with validation + reconnect
- `src/layout/` deterministic organic layout + web worker
- `src/store/` zustand store for session + flashbacks + people
- `src/theme/` theme tokens + emotion glow mapping

## Scripts

- `npm run dev`
- `npm run dev:mock`
- `npm run build`
- `npm run preview`
- `npm run check`
- `npm run test` / `npm run test:run`
- `npm run lint`

## High-level requirements (tracking)

- Canvas-first single-page component (Vite + React + TypeScript)
- three.js + react-three-fiber + Drei
- GSAP choreography for camera + node transitions
- No in-app mock data; connects to runtime `VITE_WS_URL`
- Scalable layout (20+ nodes) via deterministic clustering + concentric rings + organic jitter
- Progressive refinement (sketch → draft → final) via WS updates + smooth crossfade
- People arc overlay (click to highlight + soft reframe)
- Accessibility: keyboard navigation, reduced motion toggle
- Performance: lazy texture loading, texture pooling, requestIdleCallback

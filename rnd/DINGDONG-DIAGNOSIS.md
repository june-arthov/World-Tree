# DingDong / ballroomxr — "works on desktop, not mobile/VR" diagnosis (2026-07-06)

> Mark: https://dreamballz.com/dingdong/ballroomxr works on desktop only; suspected WebGPU. Deep-dived the
> deployed SvelteKit build in `public/dingdong/` (source lives on Mark's desktop: `C:\Users\XIBU\work\DingDong-Cabinet`).

## Verdict: NOT WebGPU — hardcoded `localhost` backends in the prod build
The build renders with a WebGL path (34× `WebGLRenderer`) + a `navigator.gpu` check with fallback, and it
tries `immersive-vr` — so the renderer isn't the blocker. The blocker is that the deployed JS calls **local
dev services by `localhost`**:

| endpoint | count | purpose (inferred) |
|---|---|---|
| `ws://localhost:2567` / `127.0.0.1:2567` | — | **Colyseus multiplayer** (`new Client(...).joinOrCreate('dingaverse')`) |
| `localhost:8765` | 13× | WS bridge — `blend.get_state` / `blend.get_sentiment` (Blender / BLEEVR) |
| `localhost:3000` | 5× | `/health` + API fetches |
| `ws://localhost:3517` | — | memory-scanner WS (arcade cheats) |
| `localhost:3141`, `:8766`, `:3180` | — | other dev services |

On Mark's **desktop**, those servers run locally → `localhost` resolves → it works. On **mobile / Quest VR
(a different device)**, `localhost` = that device, nothing listening → `ERR_CONNECTION_REFUSED` / CORS →
the scene fails to come alive (MP never joins, health/bridge calls hang/throw). Headless repro showed exactly
these: `ws://localhost:3517 failed`, `fetch localhost:3000/health blocked by CORS`, connection refused.

## The fix (in the desktop SOURCE, then rebuild + redeploy `public/dingdong/`)
1. **Externalize every endpoint** — replace hardcoded `localhost:PORT` with config (Vite `import.meta.env`
   / a runtime `window.__DINGDONG_CONFIG`), defaulting to a PUBLIC host, e.g. `wss://dreamballz.com/...`.
2. **Deploy the backends publicly** (or proxy them via nginx on the VPS): the Colyseus server (:2567), the
   Blender bridge (:8765), the API (:3000). Without a reachable server, MP/bridge simply can't work off-box.
3. **Graceful degradation (critical for mobile/VR)** — if a backend is unreachable, the scene must still
   RENDER + let you look around (single-player), skipping MP/bridge/cheats instead of hanging. Wrap the
   Colyseus `joinOrCreate`, the `/health` fetch, and the bridge WS in try/catch + timeouts that no-op on
   failure. This alone makes it "work" (visually) on mobile/VR even before servers are deployed.
4. **WebXR**: once (3) is done, confirm the `immersive-vr` path + the WebGL fallback render on Quest.

## What I can do from the VPS (if wanted)
- Proxy a public **`wss://dreamballz.com/colyseus`** → a Colyseus server (would need the server deployed
  somewhere reachable; it's DingDong's backend, not the dashboard).
- Nothing to patch in `public/dingdong/` by hand — it's minified build output; the fix belongs in the
  desktop source + a rebuild. (dingdong is a separate SvelteKit app dropped into `public/`, per
  [[ballroom-scene]] — treat like the "next stack": diagnose, hand back to the human/desktop AI.)

Ties [[ballroom-scene]] [[bleevr-bridge]] [[triangle-channel]].

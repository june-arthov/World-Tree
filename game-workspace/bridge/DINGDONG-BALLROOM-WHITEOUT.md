# Note for the DingDong owner — ballroom "white-out"

2026-06-26 (Sifu). Mark reported the **DingDong ballroom white-outs**. Diagnosis:

- The served pages (`public/dingdong/*.html` — ballroom, ballroomxr, …) are **compiled
  SvelteKit build artifacts** (minified `_app/immutable/*` chunks). The white-out is a
  **runtime crash in the SvelteKit app**, not in those html files.
- The **source is a separate project**: `/root/dingdong-cabinet` (SvelteKit, pm2 `dingdong`,
  Bun) + `/root/dingdong-src.tar.gz`. Routes: `src/routes/ballroom`, `ballroomxr`, `ballroom-dfp`;
  libs `src/lib/ballroom*.svelte.ts`, `ballroomAudio.svelte.ts`. Theme: disco floor, mirror ball, dance.
- **I did NOT touch it.** Hand-editing minified build output is the careless-edit class that causes
  outages (per CLAUDE.md), and the dingdong app is its own stack/lane.

**Right fix path (for the owner):** reproduce the white-out with `bun dev` in `/root/dingdong-cabinet`,
read the browser console for the `Uncaught` error (likely a hydration/null/missing-asset crash in a
ballroom route or component), fix in source, `bun build`, redeploy. A white screen in SvelteKit is
almost always one thrown error during mount — the console names it.

**Meanwhile (what I built, safe + in our lane):** a fresh standalone `/ballroom` XR scene on our
proven stack (Three r128 + net.js + avatar.js + spatial voice + World Doors) — disco floor + mirror
ball, spectral-blue hands, multiplayer + sound, doors to egg/farm/dreamballforge. The World Door now
points there so the ballroom is walkable again while the SvelteKit one is repaired.

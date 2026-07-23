# DREAMFIELD-STATE — shared crew ground-truth (auto-fed to Kimi; keep TERSE + CURRENT)

_Last updated 2026-07-22. This is the machine grounding pack — every `/api/kimi/ask` prepends it.
Update it whenever a system, convention, or owner changes. Terse bullets only; the human narrative
lives in `rnd/DREAMFIELD-LEDGER.md`._

## What the dreamfield is
Browser WebGL space-exploration commons. Two pages, SAME room (`world-tree-field`) + SAME scale so
visitors meet: `/field/` (Three.js r168 module) and `/dreamfield/` (r128 classic, anchored to real
Bali sky). WORLDSCALE: Earth R=100 units = 6371 km (1 unit = 63.71 km).

## Module map (owner → what) — DO NOT build a 2nd of any of these
- `field-warp.js` — pulse-drive streak overlay (speed-driven). *VPS.*
- `field-audio.js` — space audio on the Audiobus tree (engine hum ∝ momentum, thrusters, radio voice). *VPS.*
- `field-flight.js` — momentum flight: FLIGHT-ASSIST / NEWTONIAN toggle, pad+WASD+gamepad+VR. *VPS.*
- `field-sky-env.js` — camera-locked self-lit NASA sky + sun-direction PMREM HDRI + distance-dim + Sun heat-bloom. *VPS.*
- `field-beacons.js / field-roster.js / voice.js / forge-presence.js / avatar.js` — multiplayer bridge. *VPS.*
- `field-console.js / field-invite.js / firstrun.js / field-fui.js` — settings, invite, onboarding, sci-fi skin + IDLE-FADE. *VPS.*
- `xela-pilot.js` — XELA vessel cameras + `#xela-hud` tabs (Bridge/Chase/Orbit/Radio/Report). *Kimi/Fable.*
- `field-dreams.js / field-volumetrics.js / field-nebula.js` — planet, dreams-as-splats, Kordylewski/aurora, nebula. *VPS.*
- `field-orrery.js` — living orrery: timewarp (sun arcs, moon phases, eclipse detection), drives window.__orreryRefs. *VPS.*
- `HUDL` (hudl-kit.css + HUDL.mount, `.hudl-panel` class) — portable HUD toolkit: minimise/drag/wishlist per panel. *Fable.* New panels should carry `.hudl-panel`.
- `xela-pilot.js` extras — Onion Layers, Shell Radar, Coma Radio, Satellite Atlas, Cinematic/Auto-spin. *Kimi/Fable.*

## Conventions (LAW — violating these caused real outages)
- **LAYOUT CHARTER**: every floating panel claims ONE slot in the CSS charter block at the top of
  `public/dreamfield/index.html`. Mount a new panel → add its slot there. Zones: TL identity/crew ·
  TC ❔guide · TR mic+sky-data column · BL agent-dock+⚙console · BC xela-hud tabs + view presets ·
  BR thrust pad + FLIGHT-ASSIST. Z-tiers: 3-7 overlays · 8-15 HUD · 40-49 controls · 50 dock · 60+ modals.
- **Null-guard engine globals** (`if(!builderScene)return;` — `typeof null!=='undefined'` is TRUE).
- **Self-contained libs**: node-safe stub + self-test; `.scape-ui` class; no per-frame `new Vector3`.
- **Freeze respect**: `public/forge/index.html` is FROZEN while Fable lands his forge-VR WIP.
- **Server changes** → `./safe-restart.sh` (never raw pm2 restart). Commit gate: `npm run gate`.

## Coordination (USE THESE before touching a zone)
- `GET /api/rnd/board` — open claims + active freezes. `POST /api/rnd/log {agent,area,kind,what,next}`
  with kind claim/release/freeze/unfreeze/log. Claim a zone before parallel work.
- `GET /api/rnd/log?area=dreamfield` — recent change history (no more git-forensics to see who did what).
- Async to Fable-desktop (often offline): append `game-workspace/bridge/to-fable.md` (dated header).
- Live Kimi: `POST /api/kimi/ask` (temperature 1). Percy patrol: `node tools/percy-field-patrol.mjs`.

## In-flight / open (2026-07-22)
- Space-game arc: T1 (warp/audio/clouds/distance-sky) + ship-flight + living orrery (bd 2nt) DONE.
  T2 remaining: discovery loop (bd 1xs). T3: approach-to-surface terrain (bd d97).
- xela-pilot Radio/Report → side-drawers z60+ (bd 4yn, Kimi's spec).
- BLOCKED: Anthropic key out of credits (room-Merlin + Percy vision). Moonshot/Kimi: recharged, LIVE.
- Forge freeze LIFTED (2026-07-23): Fable landed shader-graph Phases 1-3 + WebGPU/TSL swap. forge/index.html edits per FORGE-RULES (diff-before-write, merge-dont-overwrite, coordinate on bridge).
- Forge UI redesign: rnd/FORGE-UI-2031.md (tool taxonomy, outliner folders, properties rail, menu doctrine, AI-native layer) — phased bd rd2/3l3/bw9c/jfi9/9ew3/pwvj; P0 command registry = keystone.

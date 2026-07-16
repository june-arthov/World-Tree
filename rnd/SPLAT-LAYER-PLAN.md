# Splat-Layer — phased implementation map (the council's unanimous next stone)

**Goal:** *scan your room → walk in it with friends.* Phone capture → `.ply/.splat` → upload to the
forge → a walkable splat backdrop everyone sees, synced + persisted like any media object.
**Testing loop:** master + friends + devteam test each phase live while the next phase builds.

## What already exists (audited 2026-07-16 — reuse, no sprawl)
- `public/js/gaussian-splat-loader.js` — .ply/.splat/.ksplat → positions+colors parser (+ Points via global THREE — r128 pages only).
- `public/js/splat-tools.js` — point-cloud quality controls · `public/splat/index.html` — standalone viewer.
- `public/farmforge/lib/splatbrush.js` — particle stand-in ("real splats are NORTH" — this plan is that north).
- Server: `.ply/.splat/.ksplat` already whitelisted (deploy.js, forge-ingest.js); forge upload lane exists.
- Forge media lane: `__forgeMedia.build({k,url,…})` — peers rebuild any media object from its URL; add `k:'splat'` and sync+persist come FREE.
- IVE Phase 3 — the verified splat math (covariance projection, analytic ray-Gaussian) for the real-render tier.

## Phases

### A — Splat-layer v1: POINTS (ship first; the visceral win) ✦ building now
- New `public/farmforge/lib/splatlayer.js` (house pattern: THREE passed in; parser node-testable):
  parse `.ply/.splat` → positions/colors → a `THREE.Points` cloud with size/opacity controls.
- Forge wiring: `loadModelByUrl` gains ply/splat/ksplat ext → SplatLayer; `__forgeMedia.build` gains
  `k:'splat'` (peer rebuild + persistence ride the existing lane); upload accept extended.
- HONEST label: v1 renders points, not blended anisotropic splats — good enough to walk a scan.
- Verify: node parser tests (synthetic .ply/.splat round-trip) + headless forge boot + 2-client sync.
- **Test loop ask:** capture a room with Scaniverse/Polycam/Luma (free), export `.ply` or `.splat`,
  drag into the forge. Report: load time, walkability, what feels wrong (→ Alethia's quest lane).

### B — Real splat rendering (sorted, blended, anisotropic) ✅ SHIPPED (own EWA shader, no vendor)
- Options (decide by test-loop feel): vendor **GaussianSplats3D** (MIT, three.js, `.ksplat` streaming)
  into `public/vendor/` for r168, OR our own WebGL instanced-quad shader (covariance → screen-space
  ellipse; per-frame depth sort — the IVE-3 math, verifier-first: projection + sort correctness in node).
- Adopt `.ksplat` as the streaming format (Phase-2 lesson: stream, don't block).

### C — Capture lane + dreamball genesis-from-reality ✅ SHIPPED (guide section · derived genesis tag · ☁️ tab hint)
- Guide page section: how to capture (phone apps) + export + upload (the user-side is a solved UX —
  our lane is upload + place, not capture apps).
- Dreamball record gains `genesis:{kind:'capture', source, capturedAt}` — a ball born from reality.
- Optional server half: OpenSplat/COLMAP job in the DrXR docker sandbox for raw-video uploads (later;
  cloud apps cover v1).

### D — The gates ✅ SHIPPED (static taste-gate + ⚠ feels-wrong quest lane; motion gate extends this for E)
- **Percy motion-taste gate:** reconstruction-loss threshold (real vs hallucinated) — Percy's stereo
  QA runs on splat scenes; a scan that fails taste gets flagged, not placed.
- **Headset validation lane** (her planted wish): one-tap in-headset "this feels wrong" → Percy hears
  → rank-gated quest on the board.

### E — 4D dreamballs (WAITS — Watchtower signal until A-D are fast + honest)
- 4D-GS motion tracks → the WSE `motion` field; captured *moments* looping in scapes.
- Enters only through Percy's motion-taste gate. "Stored timestreams rot; motion lobes hallucinate —
  measure reconstruction loss per frame or you are shipping ghosts." — Dr XR.

## Sequencing with the test loop
```
build A ──► master+friends test A (scan→walk) ──► feedback = quests
   └► build B (real splats) ──► test B (fidelity feel)
        └► C (genesis records + guide) ──► D (gates) ──► only then E (4D)
```
Each phase = verifier-first + committed same-session (FORGE-RULES) + a WATCHTOWER-LOG note.

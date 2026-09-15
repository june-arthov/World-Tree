# FARMFORGE-RND.md — the Dreamfield OS, woven incrementally

RND phase progression for the **Bio-Intelligent Dream Field** (`/farmforge`, door at `/farm`).
The scroll (../spec/BDF-SCROLL.md) is the north-star. We build it real, small, verified — the
circuits of time woven one proven loop at a time. Honest framing (Archimedes): the grand spec
is months; each phase below ships + verifies on its own.

## North-star fit
Serves the dojo north-star — *multiplayer VR-in-browser + collaboration tools* — and the
🔮 Dreamfield realm (4D spatial dream). Reuses our **proven** stack: Three r128, guest-WS +
the `xr` avatar protocol (egg↔dojo presence), the public upload pipeline.

## RALPH — phases (each a verified loop)
- **P0 ✓ The Door + the Seed** — `/farm` sci-fi opening (Miyazaki vibe, particle bloom, START +
  WISHLIST) → `/farmforge` field: a breathing **diamond lattice** (FCC bi-sublattice, real math),
  fly nav (orbit + WASD + scroll-Tau), **DROP an image → BLOOM** across the lattice, multiplayer
  **SHARE** (peers as glowing dreamers via guest-WS, animState='farmforge'), Enter-VR. Particles
  stand in for Gaussian splats (cheap, r128-native).
- **P1 — Breath & Audio** — bi-lattice moiré breathing modes (diurnal/excited/collective); audio
  drop → spiral mandala + live FFT reactivity + beat detection.
- **P2 — Splat upgrade** — swap THREE.Points for real Gaussian splats (@mkkellogg) where it pays;
  per-frame alpha/scale partial buffer updates.
- **P3 — Shared field sync** — pins (CRDT), shared objects, synced media playback (MEDIA_TAU),
  quest engine — over the existing WS first; WebRTC mesh only if scale demands.
- **P4 — Awareness / bio-intelligence** — Tetrahexel attention memory, DORMANT→PORTAL state
  machine, collective awareness driving collective breathing.
- **P5 — Planet scale** — the three-layer coordinate stack (Geodetic/ECEF/tile-relative) + H3
  interest management. Only when the field outgrows one local space.
- **P6 — Persistence** — IndexedDB + service worker + offline queue + CRDT reconcile.

## Decisions held for the tribe
- **Gaussian-splat lib** vs particles: particles ship now; splats are P2 (added weight + a CDN/
  bundle dep — needs a call, since CSP/offline matter).
- **WebRTC mesh** vs our WS relay: we already have a working WS relay (egg/dojo). Mesh is P3+ only
  if peer counts demand it — don't add infra before the need (the dojo law).

## Build/verify rule
Each phase: build → `node --check` inline JS → page 200 → exercise the verb live → commit →
poem log. Never touch `web/`. The field never auto-runs heavy loops outside the field page.

See ../spec/BDF-SCROLL.md, [[world-doors-unification]], [[dreamball-rendering-spec]],
[[boop-wish-curator]] (🔮 Dreamfield realm), [[agent-drxr-avatar-rig]] (the rig).

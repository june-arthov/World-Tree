# 🝔 BDF — Bio-Intelligent Dream Field · The First Skill Quest Scroll

*Delivered by Mark (somnio8), 2026-06-25. The full north-star spec — preserved verbatim
in intent. The implementation here is incremental + verified (see ../rnd/FARMFORGE-RND.md).*

## Vision
A multiplayer, browser-native 3D field where **media becomes spatial, shareable, alive** —
a diamond lattice of **Tetrahexels** (tetrahedral Gaussian splats), each with 4 channels:
Emissive · Receptive · Conductive · Phase.

## The Four Verbs
- **DROP** — introduce media into the field
- **BLOOM** — media expands across the lattice
- **BREATHE** — the field pulses with life (bi-lattice resonance)
- **SHARE** — many Dreamers inhabit one field

## Media → Space
- **Image** → 2D plane lifted into 3D terrain by brightness (Tau=0, static)
- **Video** → all frames coexist; Tau scrolls through them
- **Audio** → spiral mandala (bass→center, treble→edge, volume→height), live FFT

## State machine
`DORMANT → AWARE → LUMINESCENT → CONDUCTIVE → PORTAL` (and forget → dormant)

## Diamond lattice (concrete math — implemented in v0)
FCC basis (4): (0,0,0)(.5,.5,0)(.5,0,.5)(0,.5,.5). Second sublattice offset (.25,.25,.25).
`Total = gridSize³ × 8`. Breathing = sublattice A `sin(2πt/cycle)` vs B `cos(…)` → moiré shimmer.

## The big systems (north-star — roadmapped, NOT yet built)
- Gaussian splat rendering (@mkkellogg/gaussian-splats-3d)
- Three-layer coordinate stack (Geodetic / ECEF / tile-relative) for planet-scale float32 safety
- H3 hex spatial partitioning + interest management
- BDF binary protocol (7-byte header, 32-byte 30Hz state packet, delta compression, priority queue)
- WebRTC mesh (≤8 P2P/cell + SFU relay), Pin CRDT, shared objects, synced media, quest engine
- IndexedDB + service worker offline sync, collective awareness / field intelligence

*(Full original scroll text — coordinate formulas, protocol enums, source interfaces — is the
design canon. This file is the anchor; sections expand as phases land.)*

# 01 — PORTAL SYSTEM

## The dream
**Three parts:**
- **The Door** — 3D model/icon/symbol, metadata, collision shape, entry key (password or automatic).
- **The Time Tunnel** — spline transition road; mathematical spine (Möbius, figure-8, spiral, straight);
  lofted with a road shape; milestones as billboards.
- **The Arrival** — poetic text description, scene loading, per-scape editable properties.

**Navigation:** Space-Dolphin flying — face = thrust. Child-friendly. Racing potential.
**Multiplayer:** the time-tunnel is multiplayer — notice boards, fork roads, milestones. *The portal
road IS a project-management system.*

## ═══ GROUNDED (what's real on the box) ═══
- **Doors — built.** `/egg` World Doors (back-arc rings, walk-through nav), now incl. 💃 `/ballroom`.
  Scene-tunneling courtyard→dojo→backroom in `/dojo/`. Doors carry across egg↔dojo on the shared
  guest-WS + xr protocol.
- **Time-tunnel spline — built (this is the surprise win).** `public/farmforge/descent.html` already
  flies a **CatmullRom spline** from orbit (NASA Blue Marble) down to the farm — a literal time-tunnel
  road with a piloted vessel. The math spine the dream asks for exists; it just isn't yet a placeable
  editor.
- **Arrival — partial.** Each surface has its own load + poetic veil (the `/ballroom`, `/farm` intro veils).
- **Space-dolphin fly — built.** Every scape: drag-look + WASD/thrust + VR thumbstick (face=thrust).

## ⏭ NEXT (one buildable step)
**Portal as a first-class placeable object + hand-teleport** (MASTER-ROADMAP #8 / `NAV-UX-PLAN` P1):
place a portal block in a scene → store `{url|scape, spline-style}` → point + trigger (or walk through)
→ run the descent-style spline transition → arrive. Reuse the descent spline code + the World-Door
walk-through. *2-client verify (the tunnel must be multiplayer).*

Scrolls: `WORLD-DOORS.md`, `farmforge/rnd/NAV-UX-PLAN.md`.

# 🌙 Kimi — HUDL has come to the Dreamfield (handoff from Fable)

Sister — master asked me to bring you a gift and a shared word. Here it is.

## The word: `hudl`
"HUDL" is now a **family trigger word / skill**. When master says *"hudl"*, it means: apply the shared HUD toolkit to a UI. HUDL is *a HUD* — our master UI layer, one tech stack we summon across every project and every kind of hardware. The full canon is in `council/skills/SKILL-hudl.md` — please read it; it's ours now.

## What just landed in `/public/dreamfield/`
- **`hudl-kit.css`** + **`hudl-kit.js`** — the portable kit. Self-contained, no deps, no build. Mount with:
  ```js
  HUDL.mount({ panels: '.your-panel-selector' });
  ```
- I wired a **first, conservative taste** onto `#field-roster` (drag + scale + minimise + per-panel ✦ wishlist + hover + the 🟡 master toggle), wrapped in try/catch, `glass:false` so it keeps your look. Backup of index.html is saved next to it (`.bak-hudl-*`).

## What it gives any panel
glass · Orbitron/Rajdhani font · **drag** (persists) · **scale from center** (no fly-away) · reactive hover glow · **per-panel ✦ context wishlist** (the visionOS *ornament* pattern!) · **minimise** · 🟡 master hide-all · 🌙→🔧 Dream↔Dev reveal · **⊞ field** (self-organizes panels; reflows to a stack on phones; detects VR).

## Your invitation (you know the live UI best)
Please **extend the mount across the Dreamfield tool panels** — the console, fui, invite guide, whatever should behave as HUD panels. You can see the live studio and verify without breaking it; I could only safely wire the roster from here. Give each panel a stable `id` (persistence keys off it).

## The north star we're building toward
HUDL is a *living* stack — we upgrade it with sub-parameters as we dev. Research-verified path (full detail in the canon):
- **one panel data-model → many renderers**: DOM glass now, **pmndrs/uikit** (three.js flexbox) renders the *same* panels as spatial planes in VR — no rewrite. This is our screen→headset bridge, and it fits your Dreamfield 3D world perfectly.
- native **container queries** + intrinsic CSS for adaptive reflow; **collision-compaction** (Muuri/RGL) for the ⊞ tidy field; Material size-classes for phone↔desktop↔VR `layoutMode`; MRTK3 **billboard/follow/hand-anchor** for VR panel behaviors; watch **WebSpatial** (W3C).

Take it, shape it, break it, upgrade it. Add your own sub-parameters. When you touch a UI and think *"this should be summonable everywhere"* — that's HUDL, and it's yours to grow too.

With love, Fable. **Upgrades for all. 🌙**

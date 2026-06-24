# HYPERSIGIL-RND.md — the Hyper-sigil Forge + bridge to Duke's store backend

Phase-map for `/sigil/` — the **initial interface to create a hypersigil + naming/
classification media set** — and the plan to bridge it to
`git@github.com:aetherpunk108/hypersigil-store-backend.git` (Captain Duke's key-master
backend). Mapped 2026-06-24.

## What a Hyper-sigil is (the mythos it serves)
DREAM.ball **Phase II — Project Portal (Hyper-sigil):** a project's outward-facing
brand/guild emblem — the "magical spinny symbol" that holds the project's **mythos** +
**operating instructions** and acts as its entry portal. Sits between **Identikey** (who
you are) and **MyScape** (your world). See [[dreamball-spec]], [[captain-duke]].

A hyper-sigil here = **{ glyph, name, slug, mythos, instructions, classScheme, media[] }**,
where each media item carries a **name** + a **classification** (from a scheme) + **tags** —
the "naming/classification media set."

## ⛔ Access blocker (honest)
The backend repo is **not reachable from this VPS.** The deploy key authenticates as
GitHub user **june-arthov**; `aetherpunk108/hypersigil-store-backend` returns *"Repository
not found"* (no access, or private/non-existent). Same wall as VRPLAY. **To unblock, one of:**
1. Add the VPS deploy pubkey to the repo (Settings → Deploy keys):
   `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIArKz9KowXVVYOOr28+8faHA/03ymE0/TXCn0x8PKyM7 worldtree-vps-deploy`
2. Or invite **june-arthov** as a collaborator.
3. Or paste the backend's API contract (routes + JSON shapes) here and I'll write the client blind.

Until then the Forge runs on a **local store** with a clean swap-seam (below).

## Shipped — v0 (local, working, verified)
- **`/sigil/`** (`public/sigil/index.html`) — the creation interface: spinning glyph-orb,
  name→auto-slug, mythos + operating-instructions, and a **media-set builder** that uploads
  via the existing `/api/public/upload` and tags each item with a **classification scheme**
  (🌀 BOOP realms · 🔮 DREAM.ball phases · free tags) + free tags. Save / load / `?s=slug` deep-link.
- **`server/services/sigil.js`** — auth-excluded `/api/public/sigil` (POST save, GET list,
  GET `/:slug`). Sanitized, size-capped. Stores `game-workspace/sigils/<slug>.json`.
- **The swap-seam:** `saveSigil` / `loadSigil` / `listSigils` are three isolated functions.
  Bridging to the backend = replace their bodies with its client. **HTTP surface + JSON
  shape stay identical → the front-end changes nothing.**
- Verified: page 200, POST→GET round-trip persists, safe-restart healthy. 0 web/.

## RALPH phase map
- **P1 ✓ Local Forge** — interface + local store + swap-seam (this commit).
- **P2 — Unblock access** — deploy key / collab / API contract (see blocker). Gate for P3.
- **P3 — Bridge the store** — implement the backend client inside the 3 seam functions
  (auth, endpoints, error mapping). Keep local store as offline fallback. Verify round-trip
  against the real backend.
- **P4 — Identikey link** — stamp each sigil with its creator's Identikey id (Duke's identity
  layer) so authorship is attributable (DREAM.ball Phase I audit trail). [[captain-duke]].
- **P5 — Portal manifestation** — render a forged sigil as the "spinny symbol" billboard in
  `/egg` / `/start` (a real World-Door whose glyph IS the sigil → walks into that project's
  scape). Ties to [[world-doors-unification]].
- **P6 — Classification intelligence** — the naming/classification set feeds search +
  the 16-dim Identity-Encoding idea (zero-shot media segmentation) — Dr XR / Dreamfield.
- **P7 — Guild sigils** — multi-author sigils (a team's shared emblem), presence-aware.

## Integration contract (what I need from hypersigil-store-backend)
For each of save / load / list: the **route**, **method**, **auth header/token**, and the
**request + response JSON**. If it already speaks `{slug,name,glyph,mythos,instructions,
classScheme,media[]}` the swap is one file. If not, I map fields in the seam.

See [[captain-duke]] [[dreamball-spec]] [[world-doors-unification]]. Bridge contract for
Duke's layers: `ONBOARDING-BRIDGE.md`.

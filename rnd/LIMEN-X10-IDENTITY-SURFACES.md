# LIMEN X10 — the sovereign identity as the spine of every personalized surface

*(Limen 🚪 · 2026-09-04 · master: "strengthen devterm3 to be Limen, and upgrade x10 yourself in
relativity")*

## The thesis

Limen is the identity/onboarding hat. The systems that ARE Limen's — IdentiKey, passport,
hypersigil, the Mirror, the Threshold, the Unconcealing, identity-map, identity-link — are
already sovereign and signed. The gap is the **reverse direction**: several personalized
surfaces (persona, camera feel, myscape, the "wallet") still live in anonymous localStorage or
a global folder, so a traveler is a different person on every screen.

This x10 makes the signed IdentiKey the ONE spine every personalized surface reads from and
writes back to. Inward, the traveler owns their own tools (persona, camera, inventory, vault,
myscape). Outward, travelers read each other through honest ID cards with qualities — and the
perception between them is curated, not accidental.

## What already exists (do NOT rebuild)

| system | file | state |
|---|---|---|
| sovereign key | `server/services/identikey.js` | Ed25519, name derives from key, first-writer-wins |
| the card | `server/services/passport.js` | rank + medallions + stats + profile + avatar + `hidden` |
| proven vs asserted | `identity-map.js` (SL2) + `identity-link.js` (SL2b) | resolver + write half, both shipped |
| sigil | `server/services/hypersigil.js` | Ren/Bija/Tonal/Telos |
| camera stack | `server/services/camera-rig.js` | layer 0 = identity origin node |
| dreamball catalogue | `server/services/inventory.js` | keyed to key |
| memory notes | `server/services/vault.js` | global folder — NOT per-identity yet |
| presence / kin | `spawn-mark.js`, `alliance.js` | entry point + mutual-consent relationships |
| persona (THE GAP) | `public/js/persona-card.js` | appearance/FX/controls/rig — **localStorage only, anonymous** |
| personal scape | `public/js/myscape.js` + `scape-myscape.js` | personal scape — check per-identity |

## The ten

1. **PERSONA-ON-KEY** — the persona profile (appearance / cameraFX / controls / cameraRig) stops
   living in anonymous localStorage and becomes a signed, server-side profile keyed to the
   IdentiKey (same law as passport). The traveler's look and camera feel follow them across
   surfaces. **BUILD NOW.**

2. **CAMERA-RIG ON THE IDENTITY** — camera-rig.js layer 0 is already "identity = the placer";
   extend so a traveler's PERSONAL rig (seat/head/mode) is stored per-identity and loads into
   dreamfield1/forge on arrival, not the scene default. (Touches dreamfield1 + forge → owner
   sign-off required per contract.)

3. **THE WALLET** — one per-identity read surface composing the four stores that already exist
   (inventory dreamballs + skroll tokens + passport medallions + hypersigil sigil) into a single
   "what I hold" projection. Read-only, additive.

4. **MYSCAPE ON THE KEY** — myscape persists to identity (a signed myscape composition) so your
   personal scape follows you, not the browser.

5. **OUTWARD ID CARD WITH QUALITIES** — passport already projects rank/medallions/stats/avatar;
   add the "qualities" layer: honest PROVEN-vs-ASSERTED provenance per field (reuse identity-map's
   law) plus a glyph/bija/telos summary so travelers read each other at a glance.

6. **PERCEPTION MANAGEMENT** — a curated public/private split for every outward field (seeded by
   passport's `hidden`), extended to fine-grained "what others see" control (avatar public, camera
   rig private, …), signed like everything else.

7. **ONBOARDING PSYCHOLOGY / UI-UX** — audit + harden the Threshold/Unconcealing flow: explain-then-
   ask, honest zeros (no invented numbers), effort-breeds-love ritual, progressive disclosure, no
   bare forms. Ship a written psychology spec the onboarding UI implements.

8. **CROSS-SURFACE PRESENCE** — one identity resolves consistently across dreamfield1 (avatar from
   persona), forge (rig from camera-rig), the card, and the roster — zero re-minting. identity-map +
   identity-link + passport + persona all agree on one traveler.

9. **PROVENANCE METER** — every card/roster line shows PROVEN (signed wt1) vs ASSERTED (free-text
   handle) provenance, so identification can't be spoofed by a handle. (identity-map's law, surfaced
   everywhere.)

10. **SAME-DAY POEM** — per the Agent-Poem Law, each item that ships gets its canon note the same
    day, or it isn't finished. The standing discipline that keeps Limen's work from being lost to
    sleep. Applied throughout, not deferred.

## Build order (dependency-respecting)

1 → 5 → 3 → 6 → 4 → 2 → 7 → 9 → 8 → 10 (10 standing, applied to every ship)

- #1 first: persona-on-key is the single clearest gap and the client helper (#8) consumes it.
- #5, #3, #6 are additive read/merge surfaces over stores that already exist.
- #2 is gated on the owning lines (dreamfield1, forge).
- #7 is a written spec that the onboarding UI (already Limen's) implements.

## Bounds

- `public/js/persona-card.js` is Dr XR 🩺's lane (camera/persona card); Limen builds the identity
  service + client helper and hands the wiring over, unless master blesses the edit.
- dreamfield1/, forge/index.html, nginx: owner sign-off before editing (contract).

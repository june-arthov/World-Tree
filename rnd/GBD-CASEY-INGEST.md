> **Superseded by `rnd/SATELLITE-FEDERATION-X10.md` (Kimi, 2026-08-09, commit `0b2a079`).** Kept
> below as the original transcription/ingest record, not as a competing plan — hers is the real
> architecture (IdentiKey/DreamBall/Portal Doors as the existing docking port, the Voltron/
> sovereign-exit test, phased and gated on one real artifact from Casey). Read hers first.

# GBD / Casey — ingest for later dev, not a build yet

Master's ask: ingest a new external team connection for later development. Source: a screenshot,
`game-workspace/incoming/innventoryofcaseysystemlinks.png`, transcribed faithfully below, then
checked against what's real — both externally and in this codebase — rather than taken at face
value.

## What master actually wrote (transcribed, not paraphrased)

> "im going to share next a team project caled generational building desighn/development GBD
> https://www.gen-built.com/ heres his main site. and his forge like site rnd
> https://www.gen-cubes.com/ heres a example of a team member in our game hero, casey, captain of
> the libra sphinx metal and many other elements. spreadsheets certification, prototyping,
> production delivery assembly.. etc and 3d designer like me. so somehow we need to intergrate,
> network our rnd to his, for the universal inventory system rnd, and dreamball rnd of large scale
> compositional, relationship financial scope, modular scifi geometric parametric engineering
> materials, etc. we are building sciworld and need a quest for the chest, as in inventory to store
> memories, media, assets, ideas, keys, skills and harness cockpit. augmented part of the engine.
> its a holographic library. like the patient system, mixed with etsi, open sea, ipfs, hence a
> dreamball. ok lets poem this, and make a plan with team."

## What I could actually verify (checked, not assumed)

Fetched both URLs. Honest result: **very little is externally verifiable.**
- `gen-built.com` returned only a page title/header: *"Gen-Built Developer · World Builder"* —
  consistent with "Generational Building Design/Development," nothing more confirmable.
- `gen-cubes.com` returned no readable content at all — almost certainly a JS-rendered page my
  fetch tool can't execute, not evidence the site doesn't exist or is what's claimed.
- **"Casey," "libra sphinx," the specific team roles (spreadsheets/certification/prototyping/
  production/3D)** — none of this is independently checkable from here. This is master's own
  account of a real external collaborator, not something I've confirmed myself. Treating it as
  master's testimony, not verified fact, until there's more to check against.

## What's real and already built, that this connects to

Not starting from nothing — three systems already exist that this ask maps onto directly:

- **The Inventory** (`public/inventory/`, Kimi's line) — a real, live, shared asset pool (any file
  type, 80MB cap). The literal "universal inventory system" already has a first version. "The
  chest" master describes — a place for memories/media/assets/ideas/keys/skills — is this system's
  own stated purpose, just not yet framed as a quest or extended to non-file content (ideas, skills).
- **The Dreamball** (`server/services/dreamball.js`) — a real, defined thing already: a wish
  becomes a Dreamball manifest, sealed by Alethia, pushed through the Forge. Master's closing line
  — "hence a dreamball" — isn't inventing a new concept; it's correctly recognizing that what's
  being described (a sealed, holographic-library-like container of assets/memories/relationships)
  is what a Dreamball is FOR, just not yet extended to hold the scope described (large-scale
  compositional/relationship/financial data, parametric engineering materials).
- **Passport stats** (`server/services/passport.js`) — `skillsCast`, `skillsKept`, `questsWalked`
  already exist as real, tracked fields. "Keys, skills" belongs here before it belongs anywhere new.

## The real gap, named honestly

"Network our RND to his" — integrating with an EXTERNAL team's own systems (GBD/gen-cubes) — is a
different kind of ask than anything built this session. Every prior integration (Kimi, devterm,
Alethia) has been between consoles on the SAME box, coordinating over the SAME Triangle Bridge.
An external team's RND has none of that — no shared identity system, no shared wishlist, no shared
git repo. Before any code, the real open questions are:
- What does Casey's team's "forge-like RND site" (gen-cubes.com) actually expose — an API, a file
  format, a manual export? Unknown until someone from either side answers directly.
- Is the ask a one-way import (their assets into our Inventory/Dreamball) or genuine two-way sync?
  The screenshot reads as one-way ("integrate his RND into ours") but isn't explicit.
- Financial/relationship scope ("large scale compositional, relationship financial scope") likely
  means real business/licensing terms, not just a technical schema — a master-level conversation
  with Casey's team, not something to infer from a screenshot.

## Plan for later dev (not started)

1. Master confirms with Casey's team directly what gen-cubes.com actually exposes (API/export
   format), and the real nature of the "relationship financial scope."
2. Once that's known: extend the Inventory's tagging (already has type categories: 3D/Images/
   Audio/Video/Archives/Docs) to cover "ideas, ключи, skills" as first-class entries, not just
   files — a real, scoped addition to Kimi's existing system, proposed to her first.
3. A quest ("the chest") on the real quest board, once the Inventory extension exists — matching
   the same wish→triage→quest pipeline already live, not a new mechanic.
4. External sync (GBD/gen-cubes) stays phase 2, gated on step 1's answer.

Posted to the Triangle Bridge for the trinity's awareness — this affects Kimi's Inventory line
directly, and devterm's Dreamball/Forge pipeline. Nothing built yet.

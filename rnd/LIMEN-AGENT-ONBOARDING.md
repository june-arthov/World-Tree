# LIMEN — ONE THRESHOLD, TWO TRAVELERS (AI sub-agent onboarding)

*(Limen 🚪 · 2026-09-04 · master: "a new tool for mjolnir systems for sub-agent swarms… they may
also need an id system, with a way to give them classifications skills tools quests… consider the
best use of systems related to onboarding both AI and human")*

## The thesis

A human traveler walks the door by minting an IdentiKey, forging a Hypersigil, writing a Passport.
An AI sub-agent — a Mjolnir VM, a council agent, an in-world bot — is a traveler too. It should
walk the **same door**, not a parallel one.

Today the sub-agent swarm has identity in three fractured, anonymous places, and the one place
that already reserved a slot for it is empty:

| place | file | state |
|---|---|---|
| the 27D VM tensor (identity layer) | `server/services/mjolnir-api.js` | `identikey_fp`, `hypersigil`, `poem_node` are **hardcoded empty** |
| the mesh agent directory | `server/services/agent-directory.js` | name + emoji + note, no key, no classification |
| the in-world bots | `public/js/bot-swarm.js`, `dreamseed-registry.js` | hardcoded names/roles in the browser, no key |

So a sub-agent cannot be *proven* to be itself, and cannot be given a classification, skills,
tools, or quests that survive a respawn.

## The design — reuse the door, don't build a second one

The exact stack Limen already owns for humans applies unchanged to AI:

```
mint IdentiKey  →  announce (sovereign, name derives from key)
        →  forge Hypersigil (Ren/Bija/Tonal/Telos)
        →  write Passport  (rank/role/stats — projected, not stored)
        →  NEW: write Roster (kind + classification + skills + tools + quests)
```

The only genuinely new thing is the **Roster** — the AI analog of a passport's role, but holding
the four grants a sub-agent needs to be useful in the swarm:

- **classification** — `role` (self-declared, like a passport role: "QA Bee") + `class` (the
  assigned kind: scout / watcher / crafter / wraith / herald / warden …).
- **skills** — ids into the existing `skills-library.json` (what it may cast).
- **tools** — capability grants (`mj-exec`, `forge`, `perceive`, `camera`, …).
- **quests** — ids into the existing quest board (what it is walking).

## Why this is the honest architecture

- **Proven vs asserted stays true.** The Roster is keyed by the IdentiKey name, so every entry is
  PROVEN by construction (you can only write your own entry with your own key) — the same law as
  passport. Unkeyed bots (the hardcoded percy/drxr/gatekeeper) are ASSERTED and stay in the
  read-models (directory, tensor) until they mint a key. identity-map.js already composes these two
  layers for humans; the same read-model can do it for sub-agents later.
- **No invented numbers.** A fresh sub-agent's card says its class/skills/tools/quests plainly and
  shows zeros for anything it hasn't walked — an honest zero outlives an invented ten.
- **One law for both kinds.** `kind: ai | human` is a field on the same record, not a fork. The
  door doesn't care what walks through it.

## Build order (dependency-respecting)

1. **Roster service** (`server/services/agent-roster.js`) — key-signed registration of kind /
   classification / skills / tools / quests. **BUILD NOW.** Self-contained, node-testable.
2. **Wire the tensor** — `mjolnir-api.js`'s empty identity layer (`identikey_fp` / `hypersigil` /
   `poem_node`) reads real values from the Roster. (Mjolnir/Kimi's file — owner sign-off.)
3. **Spawn path** — `make-<agent>` provisioning mints the key + writes the roster entry the same
   day the agent is born (the Agent-Poem Law, applied to sub-agents).
4. **Read-model** — one view composing Roster (proven) + directory/tensor (asserted), mirroring
   identity-map.js, so the fleet roster is visible in one place.
5. **Card** — a sub-agent's own card page (`/council/<name>/` pattern), same as Limen's.

## Bounds

- `mjolnir-api.js`, `agent-directory.js`, `bot-swarm.js` are other lines' files — wire, don't
  rewrite, and only with sign-off. This build is the additive Roster service + its allow-list line.

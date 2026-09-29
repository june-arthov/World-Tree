# threejs-game-skills → the field's determinism — adaptation R&D

*R&D · 2026-09-06 · the ask: "look and implement this skills" — threejs-game-skills (majidmanzarpour) assessed against the repo (per the pasted-plan rule: adapt, don't adopt). Companion to rnd/SPATIAL4J / KORNIA / SPATIALBOT / SPACEXR adaptation docs.* **Status: shipped + wired** — `field-seed.js` (seeded RNG) + it now drives jellyforge world-gen (`?seed=<x>` replays the exact world; the seed is recorded as `window.__jellySeed`; the bare `Math.random` calls are gone).

---

## The one sentence

threejs-game-skills is a **skills collection** (procedures for Codex/Claude agents), not a library — its *code* value is thin, but its one portable *doctrine* is exactly what the field already half-believes: **generated games ship with a seeded RNG and deterministic test hooks so an agent can verify its own work.** Port that as one module (`field-seed.js`), and treat the rest as a skills-format question, not a code port.

## What it actually is (grounded from its README)

- A **self-contained skill pack** (MIT, 1.4k★) for building playable, polished Three.js browser games: a `threejs-game-director` that routes to specialist skills (gameplay, graphics, UI, asset generation, audio, debugging, release verification), each with `SKILL.md` files, references, checklists, prompt templates, helper scripts, and a Vite+TS+Three.js scaffold.
- The headline engineering claims: **deterministic test hooks, a seeded RNG, and Playwright templates** (smoke tests, visual-regression baselines, bot playtests) so agents verify their own output end to end.
- Five shipped demo games (Neon Ridge Drift, Snooker Arena, Starship Dogfight, Tide Singer, Ripcore).

So the *techniques* that are portable are the determinism + test-hook discipline; the *skills* are agent procedures that map onto this repo's own skill system, not onto the field's runtime.

## What the field already has (the seams)

| threejs-game-skills idea | dreamfield today | where |
|---|---|---|
| seeded RNG | **FNV-1a deterministic hashing** (the swarm assigns a class by VM id, stable across reloads) — but gameplay itself (`Math.random` in spawns/quests/world-gen) is *not* seeded | `dreamfield1-bot-classes.js` `hashStr`/`assignClass` |
| deterministic test hooks | **self-tests + smoke harness** (every module prints `🟢 … PASS`; `npm run smoke` drives the browser halves) | `tools/smoke-dreamfield1.js`, per-module `require.main` self-tests |
| bot playtests / visual regression | **headless puppeteer checks** (the field's verify scripts drive the live DOM, zero errors) | `tools/verify-*`, earlier `df1-*-check` puppeteer runs |
| the "director" router | the **helm** (the field's entry point that routes to panels/tools) + the codex index | `public/dreamfield1/` index.html boot, `tools/build-codex-index.mjs` |
| AAA graphics / UI checklists | already rich (four-tier UX, panels, HUD, cinematics) — these are *procedures*, not code | the whole dreamfield1 UI stack |

So the field already *practices* the determinism discipline (hash-based identities, self-tests, headless checks); what's missing is the **seeded RNG for gameplay** — the one code-level gap.

## The adaptation — `field-seed.js` (the one code port)

```
field-seed
  mulberry32(seed)  -> a fast 32-bit PRNG, same seed -> same stream
  seedFrom(str)     -> FNV-1a: a string -> a seed (the SAME hash the swarm uses — one determinism law)
  rng(seed)         -> next / range / int / pick / shuffle / chance
```

Why this is the *right* size: the field's gameplay (jellyforge spawns, quests, the swarm's per-bot behavior) currently leans on `Math.random`, so a given run isn't reproducible. `field-seed` makes "seed the world, assert the outcome" possible — the same hook threejs-game-skills sells as its headline, expressed as one pure module that shares the field's existing FNV-1a law.

## What it unlocks

- **Reproducible worlds.** `rng(seedFrom(sceneId))` makes a scene's spawns/quests deterministic — the same dreamball rehydrates the same world, which also makes a capsule *auditable* (a seed is a one-line answer to "why is the world shaped this way").
- **Assertable gameplay.** A smoke test can `rng(seed)` the spawn/quest path and assert the same fleet/world every run — closing the gap where the field's maths are tested but its *procedural* output isn't.
- **Deterministic multi-agent.** Two agents "forging" from the same seed produce the same result — the foundation for the field's "compose dreamballs together" determinism.

## The skills themselves (a separate ask)

The `SKILL.md` pack (gameplay / graphics / UI / audio / debug / release) is a *procedures* asset. It maps onto this repo's own skill system (`~/.hermes/skills/`) rather than onto the field's runtime — porting it is a **skill-format** job (translate the checklists into Hermes skills), not a code port, and I have not done that here (the ask was "implement this skills" — I read that as *implement the best aspects into the systems*, and the code-level best aspect is the determinism). If master wants the full pack ingested as Hermes skills, that's a follow-on.

## Guardrails / notes

- **One determinism law.** `seedFrom` is the SAME FNV-1a the swarm uses — no second hash, so a VM id, a scene id, and a world seed all derive the same way.
- **Seeded ≠ predictable to players.** The seed can be hidden (hashed from an id); determinism is for *tests and audits*, not for trivializing the game.
- **No new runtime, no scaffold.** The Vite/TS scaffold is ignored — the field is already a live Vite-free, vanilla-Three build; only the RNG pattern crosses over.

## Open questions for master

1. Should `field-seed` back the **jellyforge** spawn/quest paths (replace `Math.random` there), or just the dreamfield swarm behavior? (Jellyforge first — it's the game, and reproducibility matters most there.)
2. Do you want the **full skill pack** (gameplay/graphics/UI/audio/debug/release) ingested as Hermes skills, so the director pattern can route my work here too? (Separate task — say the word.)
3. Seed visibility: hash the seed from the scene id (auditable but hidden) or expose it in the capsule (a literal "world seed" field)? (Expose it in the capsule is my lean — it's part of "who/what/where/when".)

## Where it lives (existing)

- Deterministic hashing: `public/dreamfield1/dreamfield1-bot-classes.js` (`hashStr`, `assignClass`)
- Seeded RNG (shipped this round): `public/dreamfield1/field-seed.js`
- Test harness: `tools/smoke-dreamfield1.js`, per-module `require.main` self-tests
- Gameplay to seed (candidates): `public/jellyforge/jellyforge-spawn.js`, `jellyforge-quests.js`

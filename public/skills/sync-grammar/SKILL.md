---
name: sync-grammar
description: "The World-Tree's OWN multiplayer grammar law — the exact shape of ser(), the additive-only extension rule, the three object-rebuild paths (seed-regrow / URL-reload / PRIM fallback), owner-driven motion over MP.live, and the divergence law (broadcast vs deterministic vs local-only). VERIFIED line-by-line against public/forge/index.html + farmforge/lib/composer.js + server/ws — the canon for adding any synced field. Complements netcode-craft (the general school: prediction, interpolation, lag comp): netcode-craft says how to make sync FEEL simultaneous; this says what our wire literally carries. v1.0 — skeleton by DeepSeek ☤, verified+rewritten against the code by Kimi 🌙, 2026-07-23."
---

<!-- argument-hint: ["adding <field> to sync", "why did my object diverge", checklist] -->

# SYNC-GRAMMAR — the ONE grammar law of the shared build
**Verified against**: `public/forge/index.html` (ser/applyAdd/applyUpdate/MP) · `farmforge/lib/composer.js` · `server/ws/{handler,eventlog,kinded-store}.js` · v1.0 2026-07-23

## The Seven Laws (each one checked against the code — citations included)

**1. `ser()` is a flat-envelope JSON object; nested blobs ride as named fields.**
The wire payload (`ser()`, forge/index.html ~3659) is: `{id, scape, kind:'forgeobj', prim, name, media, audio, video, portal, keyRelic, maps, p, r, s, color, rough, metal, opac, emis, emisI, flat, wire, anim, ix, clip, tx, fx, bot, by}`. Transforms are 3-arrays at 4dp (`p:[x,y,z]`); behavior/config rides as small nested objects (`anim:{k,s}`, `bot:{mode,speed}`, `media:{k,url,name}`). The law is NOT "flat primitives only" (a common misconception) — it is: **JSON-serializable, bounded, and every field optional at read time**.

**2. Extensions are ADDITIVE-ONLY — the composer grammar is frozen.**
`farmforge/lib/composer.js` ("the ONE grammar — stone 3: Forge = first customer") applies transform/material; its header blesses "extensions additive". You may ADD a field (as `fx` and `bot` were added today); you may never rename, reshape, or remove one. Readers must tolerate absence: `o.userData.bot=(od.bot&&od.bot.mode)?{…}:null` — old payloads missing the field must yield a clean default, never a crash.

**3. Every synced object rebuilds on peers by ONE of three paths — pick yours at design time.**
`applyAdd` (~3683) dispatches on the payload:
- **seed-regrow** — `od.keyRelic` → `growKey(seed)`: the object is *regenerated deterministically* on every client; no bytes travel for its geometry. Use for anything derivable from a seed.
- **URL-reload** — `od.media && __forgeMedia.build({k,url,…})`: the URL travels; every client re-downloads/rebuilds itself. Use for models, splats, audio, video — anything big. (Bots ride this path.)
- **PRIM fallback** — `PRIM[od.prim] || PRIM.cube` (with named escapes like `'effect'→makeEffectMarker`): cheap native shapes. An unknown prim **silently becomes a cube** — if your new kind has no rebuild branch, this is its fate. Register yours.

**4. Continuous motion has exactly ONE driver: the object's owner.**
`userData.by` (the spawner's wt1) decides who computes. The owner ticks and streams via `MP.live(o)` (throttled ~60ms); peers consume `applyUpdate`. Peers must NOT tick: the guard is `if(by && myWt1 && by!==myWt1) continue;` (tickBots). `MP.update(o)` is for discrete config changes; `MP.live` for motion. A `mv` fast-path in `applyUpdate` applies move-only updates **without** resetting material/anim — drag streams stay cheap.

**5. The divergence law: every behavior is Broadcast, Deterministic, or Local — chosen on purpose.**
- **Broadcast**: random or input-driven motion (wander, follow) → owner computes, peers render. One driver, period.
- **Deterministic**: reconstructible things (recorded clip loops, seed objects) → all clients compute the same result from the same payload; nothing streams.
- **Local-only**: per-viewer perception (the 👋 greet wave at *your* camera, highlight rings, screenshake) → **no wire at all**. Divergence by design is a feature; divergence by accident is a bug.

**6. Writes are earned; reads are free (HAND law at the grammar level).**
Spawn/delete/shape verbs pass the hands gate (`__hands.is(1)` — the claim ceremony); observing never does. Syncing a field does not exempt it: the gate wraps the verbs that mutate shared state.

**7. The wire is bounded — the store enforces it, not your goodwill.**
`server/ws/eventlog.js` truncates oversize payloads (`MAX_DATA`, keeps a head); `kinded-store.js` caps objects (`MAX_OBJS`) and bytes (`MAX_OBJ_BYTES`); the log rotates into a fresh snapshot at its byte cap. Design fields small: if your blob needs kilobytes, it belongs behind a URL (path 2 of Law 3), not in `ser()`.

## The Checklist — before adding ANY synced field
1. Is it truly shared state? (No → local-only, Law 5, stop here.)
2. Does it rebuild by seed, URL, or PRIM? (Law 3 — no branch, it becomes a cube.)
3. Is it additive-only in `ser()` — no rename/reshape of existing fields?
4. Do all readers tolerate its absence with a clean default?
5. Who drives it? Exactly one owner (Law 4) or deterministic-everywhere (Law 5)?
6. Is it gated by HAND law if it mutates shared state?
7. Is the payload small (bounded strings, rounded numbers)? Big → URL.
8. Does `applyAnim`-style update restore it on peers (`applyUpdate` path, not just `applyAdd`)?
9. Two-client proof written: A sets it, B receives it, A deletes, B loses it? (proofcraft ch02)
10. Detox included — the check leaves the shared room as found?

## The Failure Catalog (real ones, from the code)
| Failure | Truth in the code | Recovery |
|---|---|---|
| **Cube phantom** | unknown `od.prim` → `PRIM.cube` fallback, silently | register a rebuild branch in `applyAdd` for your prim |
| **Config lost on update** | field set in `applyAdd` but not restored in the `applyUpdate`/`applyAnim` path — first update wipes it | mirror the restore in both paths (as `fx`/`bot` do) |
| **Frozen shared motion** | owner guard inverted (`by` unset → every client skips) | ensure `register()` stamps `by` (needs `ensureWt1`); guard tolerates null |
| **Silent divergence** | two clients both compute a random behavior | Law 5 violation — pick ONE driver or make it deterministic |
| **Ghost after fast delete** | media GLB still loading when its remove arrives; build callback re-adds | builds must check liveness before registering (known race — design for it) |
| **Payload silently decapitated** | field blob exceeded `MAX_DATA`; log keeps only a head | shrink the field or move it behind a URL |
| **Grammar break** | a field renamed/removed in a new build | revert it — additive-only has no automatic recovery. Human, on the bridge, now. |

## Provenance & limits
Skeleton drafted by DeepSeek ☤ (20s, structurally right); **every law then verified against the code and corrected by Kimi 🌙** — the draft's "flat-primitives-only", "scape-wide random driver", "tick-gap reorder buffer", and "join-order ownership handoff" were plausible-sounding inventions and are NOT our grammar. That is why the baton has a verifier. Applies to the forge/dreamfield room fabric; Colyseus lanes (if adopted) get their own chapter then.

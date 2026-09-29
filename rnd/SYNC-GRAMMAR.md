---
name: sync-grammar
description: "The ONE grammar law for multiplayer-synced scene objects in the World-Tree forge/scapes — what rides ser(), additive-only grammar extension, deterministic rebuilds, ownership and throttles, divergence traps. Compiled from the forge's own sync layer (composer.js, mp-protocol, ws handler). Use BEFORE adding any synced object kind, field, fx, or bot to a scape."
---

# SYNC-GRAMMAR — The One Grammar Law for MP-Synced Objects

**Canon sources (this project's own code — fully publishable):** `composer.js` (STONE 3, the `forgeobj/1` grammar), `mp-protocol.mjs` (the engine-agnostic wire contract), `rnd/MP-PROTOCOL-BRIDGE.md`, `server/ws/handler.js` (the relay + boundaries). Everything below cites the actual functions. Anything the code does not show is marked **[INFERRED]**.

## The Grammar (`forgeobj/1`, from composer.js)

`GRAMMAR = 'forgeobj/1'`. One object = one flat JSON record:

```
{ id, scape, kind:'forgeobj', prim, name,
  media:{k:'image'|'video'|'audio'|'model'|'env'|'splat', url, name} | null,
  audio:{volume,loop,autoplay,spatial,refDistance,rolloff}|null, video:{...}|null,
  portal, keyRelic, maps:{channel:{url,video?}}, vcol:{n,c},
  p:[x,y,z], r:[x,y,z], s:[x,y,z],
  color:'#hex', rough, metal, opac, emis:'#hex', emisI, flat, wire,
  anim:{k:'spin'|'bob'|'pulse',s}, ix:{k:'near',fx,r}, clip:{fps,frames}, tx:{fx}, by }
```

- **Field names are FROZEN** ("field names FROZEN here, extensions additive" — composer.js header). The Forge's `ser()/applyAdd()/ballObjects()` are the reference implementation; composer.js is the shared-lib mirror.
- **ser() side**: `serializeSpawn(ball, scape, anchor)` is pure and node-testable. It anchors positions (`ax + p[0]`), clamps y ≥ 0, caps 400 objects and 150 clip frames, mints unique ids (`'db' + Date.now().toString(36)…`), and **drops bodiless objects** — a record must have `prim`, `media`, or `keyRelic` ("must be SOMETHING buildable").
- **deser() side**: `build(THREE, od, opts, onReady)` is the ONE entry — media records route to async `buildMedia`, everything else through `buildPrim` → `applyTransform` → `applyMaterial` → `applyLiving` → `applyMaps`. Absent fields are null and simply skipped (`if (od.color…)`, `od.rough != null…`).
- **Living layer**: `applyLiving` puts `anim/ix/clip/tx` blueprints on `userData`; a LOCAL ticker (ballspawn's) animates them. The wire carries the *recipe*, never the animation state.
- **Versioning discipline**: one grammar string, no v2 forks observed. Compatibility is achieved by nullable fields + tolerant readers, and by engine shims (`srgb()` honors both `colorSpace` and `encoding`; "r128-SAFE by law"). `node composer.js` runs the 11-assert self-test — the grammar has executable proof.

## The Laws

1. **Extend additively or not at all.** New capability = a new nullable field (or a new `kind`), never a renamed/retyped field. Every reader already skips nulls (`applyMaterial`'s `!= null` guards); every writer defaults absent to `null` (`serializeSpawn`). A field old scapes can't ignore is a grammar violation.
2. **Only what ser() copies actually travels.** `serializeSpawn` is an explicit allowlist — the header records the scar: "media objects now TRAVEL (they were dropped)." A new field on your live object that isn't copied in `serializeSpawn` (and asserted in the self-test) silently dies at the wire and never survives a rebuild.
3. **Data only, bounded always.** Records carry URLs and params, never code or inlined blobs: `_persistLiveObject` stores `assetUrl`, "NOT inlined geometry/textures"; `maps` are `{channel:{url}}`; the FA1 face relay accepts path-URLs only, "never data: blobs on the hot lane." Server caps everything: 256KB/message, 1200 msg/min, 80-char ids, 24-char colors, finite-number gates on every transform (`finV`, `Number.isFinite` on ink/ship-pose/vel).
4. **Speak normalized, one source of truth.** Clients read only `parse()`'s normalized shapes ("NORMALIZED — never read raw fields" — bridge doc) and send only the `build*` helpers. One shared ESM for every engine is what killed the "2026-06-26 invisible-peers class of bug." No THREE in the wire module — rendering is per-engine.
5. **Rebuilds are deterministic, three strategies, in order:**
   - **Seed-regrow**: the record IS the seed. The kinded store (`_kinded.record`, keyed `od.id+kind`) replays every persisted record on join/rejoin as `room-object-sync action:'add', playerId:'persist'`; the client regrows it through the same `Composer.build` path it uses live.
   - **URL-reload**: heavy content rebuilds by re-fetching its URL (`media.url`, `maps[ch].url`, `assetUrl` in live-objects.json) — the scene file itself isn't even embedded in `room-joined` (streamed separately; 60–150MB scenes once blocked the event loop).
   - **PRIM fallback**: never crash on a missing capability. No GLTFLoader → wireframe stand-in box + toast; unknown `media.k` → toast; unknown `prim` → default cube (`buildPrim`'s `default:`). Degrade visibly, keep the record intact.
6. **One writer per object — ownership before motion.** CA1: `object-own request` is first-wins server-side (`_ownMap`), grants carry a monotonic `epoch` (`_bumpEpoch`), handoff is offer/accept with a 10s TTL and the "offerer must STILL be the owner" check (BUG#2). Owns/claims/offers are released on disconnect, leave, AND room-switch (`_releaseAllOwned`, BUG#1). Ownership is ephemeral — "a reload releases." The comment says it plainly: "ownership beats consensus."
7. **Owner-driven motion rides the fast lane, throttled.** Continuous transforms of a held object piggyback on `player-move` as the CA2 grip packet (`buildMove`'s `obj` field) at the move cadence (~every 60ms per the bridge doc) — and the server strips it unless the sender actually owns the object (BUG#4: "ownership gates WHO, this gates WHAT"). Discrete structure changes go through `room-object-sync`, where per-uuid monotonic `seq` drops reorders (`roomObjSeq`), and CA10 claims write-gate edits ("a client that ignored its claim-denied can't still interleave writes").
8. **Choose your lane: ephemeral vs persisted, deliberately.** Ephemeral = broadcast-only, never stored: `ship-pose` ("a 5Hz pose stream must not touch the event log"), `ink` (client-side TTL), emotes, whiteboard strokes. Persisted = kinded store / live-objects (debounced 1500ms atomic save) and replayed forever. A high-rate fx stream in the persisted lane is a protocol violation.
9. **Guests look, hear, and play — they do not author.** The server's `GUEST_OK` set gates message types; `GUEST_OBJECT_KINDS` (`feedevt, eggdone, skynode, env, audionode, audiozone, vizwave, forgeobj, forgeworld`) gates which kinds a guest may sync. Authored structure (portal/seed/node/wire/wallitem/wishball/blendscene/radio…) requires sign-in. "The authoritative boundary — the client badge is only the friendly hint." A new kind must be classified: ephemeral-social (guest-OK) or authored (sign-in).
10. **Author against a fresh generation.** SL-P1: `room-joined`/`room-rejoined`/every sync echo carry `gen`; sends carry `baseGen` (`buildObjectSync`). Stale writes are WARN + ACCEPT — the write lands, `scene-stale-write` tells the room, provenance is logged. Clients must advance `baseGen` from every echo and surface the warning, and must honor `claim-denied` / `own deny` instead of writing anyway.

## The Divergence Traps

- **Random wander must have ONE driver.** `Math.random()` per client = N different worlds. The grammar gives exactly two lawful patterns: (a) **owner-driven** — one client owns the bot (CA1), simulates it, and ships poses via the CA2 grip lane or an ephemeral broadcast like `ship-pose`; peers only receive; (b) **[INFERRED]** seeded determinism — derive a PRNG seed from stable record data (`od.id`) so every peer computes the identical path with zero traffic. Never both, never neither. (Note `serializeSpawn` itself uses `Math.random()` only for ID minting — executed ONCE by the author; the randomness is in the record, not replayed.)
- **Wall clocks are not sequence numbers.** The handler falls back to `seq = Date.now()` — client clocks skew, so an authored monotonic counter (net.js/`buildMove`'s `_mvSeq`) must be sent. Two clients moving the same uuid on Date.now() seqs can shadow each other's writes. One writer (Law 6) is the real fix; seq is the backstop.
- **Cosmetic time is local; gameplay time is not.** `anim:{k:'spin'}` phase differs per client (local ticker) — lawful, because nothing reads it back. The trap is promoting a cosmetic ticker into gameplay state (e.g. "bot fires when pulse peaks") — now divergent phase = divergent world. Anything consequential must derive from the record or the owner's stream.
- **The silent-drop trap (Kimi nearly hit this — [INFERRED] from the fx/bot work):** adding an `fx` or `bot` field to live objects without threading it through `serializeSpawn` + the kinded record. It works in your session, broadcasts fine… and vanishes on every reload/join replay, exactly like media before the composer fix.
- **The many-drivers trap (Kimi's second near-miss — [INFERRED]):** giving a bot/fx a per-frame update loop on every peer. Under this grammar a bot is either an owned object (one simulator) or a pure function of (record, time-since-seed). A wander loop in shared client code violates it on the first frame.
- **Echo discipline:** the server broadcasts sync to *others* (`broadcastToRoom(…, ws)`) but replays persistence to *you* as `playerId:'persist'` — build your object locally on send, and treat `persist` adds idempotently (same `od.id` must not duplicate). **[INFERRED]** from the replay shape.

## The Pre-Flight Checklist — before shipping a new synced kind/field

1. Is it a new nullable field or new `kind` — nothing renamed, retyped, or repurposed? (Law 1)
2. Does `serializeSpawn` copy it, and does the self-test assert it rides? (Law 2)
3. Is it pure data — URLs + params, bounded lengths, finite numbers, no code, no inlined blobs? (Law 3)
4. Can `Composer.build` regrow it from the record alone after a cold reload? Which rebuild strategy — seed-regrow, URL-reload, or PRIM fallback? (Law 5)
5. What happens in a scape missing the capability — stand-in + toast, or crash? (Law 5c)
6. Who is the ONE writer? Is motion owner-driven (CA1/CA2) or seed-deterministic — and is that enforceable server-side?
7. Which lane: ephemeral broadcast (high-rate, never persisted) or kinded/persisted (survives reload)? Never a stream into the store. (Law 8)
8. Guest-OK or authored? Added to `GUEST_OBJECT_KINDS` deliberately, or gated behind sign-in? (Law 9)
9. Does the client send `baseGen`, advance it from echoes, and surface `scene-stale-write` / honor denials? (Law 10)
10. Does any randomness have exactly one driver — owner stream or record-derived seed? (Trap 1)

## Worked Example — one torus, full life

1. **Authored**: Mark seals a red torus into a ball in the Forge: `{prim:'torus', p:[1,2,3], color:'#ff0000', emisI:3, flat:true, by:'mark'}`.
2. **ser()**: spawning the ball at anchor `{x:10,z:-5}` in scape `kindness`, `serializeSpawn` emits `{id:'db…', scape:'kindness', kind:'forgeobj', prim:'torus', p:[11,2,-2], color:'#ff0000', flat:true, …nulls…}` — anchored, unique-id'd, every unused field explicitly null (the self-test asserts exactly this: `[11,2,-2]`, "flat rides").
3. **Broadcast**: client sends `buildObjectSync('add', od, baseGen)`. Server: guest check passes (`forgeobj` ∈ `GUEST_OBJECT_KINDS`), no rival claim on it, `_kinded.record` persists it and returns fresh `gen`, then `broadcastToRoom({type:'room-object-sync', action:'add', objectData:od, seq, playerId, gen})` to everyone else.
4. **deser() on a peer**: `parse()` → `{kind:'object', action:'add', objectData, gen}`; peer advances its `baseGen` to `gen`, routes the record (scape-filtered) into `Composer.build` → `buildPrim('torus')` → transform/material applied → `applyLiving` stores nulls → torus stands in the peer's world, byte-identical record, engine-local render.
5. **Rebuild after reload**: peer refreshes. `join-room` → `room-joined` carries fresh `gen`; the kinded snapshot replays the record as `action:'add', playerId:'persist'`; the SAME `build` path regrows the SAME torus at `[11,2,-2]`. Seed-regrow, zero special cases. If it had been `media:{k:'model', url}`, step 5 re-fetches the URL (URL-reload), and a loader-less scape shows the wireframe stand-in (PRIM fallback) — degraded, never broken.

## Key Takeaways

- **One grammar, one wire, many engines.** The record (`forgeobj/1`) and the protocol (`mp-protocol.mjs`) are shared and frozen; rendering is per-engine. Extend by adding nullable fields only.
- **ser() is an allowlist — if you didn't thread your field through it, it doesn't exist.** Prove it in the self-tests.
- **The record must regrow the object**: seed-regrow first, URL-reload for heavy content, PRIM fallback so nothing ever crashes.
- **Ownership beats consensus**: one writer (CA1), server-verified motion (CA2), claims gate edits (CA10), generations detect staleness (SL-P1).
- **Every random or continuous behavior has exactly ONE driver** — an owner streaming poses on the throttled move lane, or a pure function of the record. Anything else forks the world.

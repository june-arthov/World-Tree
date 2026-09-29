---
name: netcode-craft
description: "The general netcode school — sync models, prediction/reconciliation, interpolation buffers, lag compensation, interest management, bandwidth discipline, reliability lanes, clocks, and the classic failure catalog — applied to the World-Tree stack (browser Three.js, node ws relay, Colyseus available, phones must work). v0.9-COMMONS: original expert synthesis of the publicly-taught netcode lineage (Gaffer On Games / Valve Source multiplayer docs / Quake 3 model — all famously public); contains NO book text. Book upgrade path = Multiplayer Game Programming by Glazer & Madhav when acquired. COMPLEMENTS sync-grammar (the project's own grammar law): sync-grammar says WHAT rides the wire; this says HOW to make it feel simultaneous."
---

# NETCODE-CRAFT — The Public School of Making Distributed Worlds Feel Like One World

The core truth of all netcode: **there is no shared present.** Every peer sees every other peer as they were 50–300ms ago, and nothing can fix that — only hide it. Every technique below is a different way of lying about time so the lie is pleasant. Pick the lie per state-kind, not per game.

## The Three Sync Models

**1. Deterministic lockstep** (RTS lineage: Age of Empires' "1500 archers on a 28.8 modem"). Send only *inputs*; every peer runs an identical simulation. Tiny bandwidth (bytes/tick regardless of unit count), perfect consistency, built-in replay. Costs: the sim must be bit-deterministic (floats, iteration order, RNG — brutal across browsers/CPUs), everyone waits for the slowest peer's input each tick (input latency), one desync = unrecoverable fork, and late-join requires shipping a full snapshot anyway. **Wins when:** few players, huge shared state, turn/tick-tolerant genre. **Loses on** an open metaverse with drop-in phones.

**2. Server-authoritative snapshot/state sync** (Quake→Half-Life→Source→Overwatch lineage; also Colyseus' native model). Clients send inputs/intents; the server owns truth and streams state snapshots (or deltas) back. Cheat-resistant, late-join is trivial (send the state), tolerant of packet loss (next snapshot supersedes). Costs: bandwidth scales with visible state, and it needs the whole rest of this skill (prediction, interpolation, lag comp) to feel good. **Wins when:** many players, contested/physical state, untrusted clients. This is where every serious action multiplayer lives.

**3. Event/CRDT sync** (collaborative-editing lineage: Figma, Yjs, ops-based CRDTs). State = a merge of commutative events; peers can write concurrently and converge without a central simulator. **Wins when:** state is document-like, edits are sparse, "last-writer-wins per field" is acceptable, and offline/rejoin merge matters. **Loses on** continuous contested motion — CRDTs merge *edits*, they cannot merge *physics*.

**Where the World-Tree sits today:** a **trusted relay + ownership** hybrid — the ws server relays and persists records but does not simulate; sync-grammar's Law 6 ("one writer per object, ownership beats consensus") is what substitutes for server authority. That's honest model-3-with-a-referee: correct for a cooperative build-world, and it scales socially until (a) state becomes *contested* (two players fight over one thing and fairness matters) or (b) clients can't be trusted (scores, economy). At that point the contested subset — and only it — should migrate to model 2 (a server/Colyseus room that actually simulates). Never convert the whole world; convert the *stakes*.

## Client Prediction & Reconciliation

The single biggest feel-upgrade in the school. Without it, your own avatar moves a full RTT late — unplayable above ~100ms.

- **Predict yourself, immediately.** Apply your own input locally the same frame it happens. Simultaneously send the input to the server, stamped with a **client-side input sequence number**.
- **Keep a pending-input buffer.** Every unacknowledged input stays in a ring buffer with the predicted state it produced.
- **Reconcile on server echo.** When the server's authoritative state for you arrives, it carries the last input sequence it processed. Snap your *hidden* canonical state to the server's, drop acknowledged inputs, then **re-apply every still-pending input** on top (rewind-replay). If your prediction was right — which it almost always is — the replayed result lands exactly where you already are and the player sees nothing. Only on genuine divergence (a collision you didn't know about, a rejection) does a correction appear — and even then, **smooth the visual over ~100ms** rather than snapping the mesh; correct the state instantly, ease the render.
- **Predict only what you cause and only what's deterministic-enough:** your movement, your camera, your grabbed object's motion (you own it), cosmetic muzzle-flash/sfx. **Never predict other players' intents** — you cannot know what input they pressed, so any guess is fabrication that must later be violently corrected. Others are handled by interpolation (below), a different tool for a different problem. Also don't predict server-arbitrated outcomes (pickups, hit confirms, purchases): show an optimistic *cue* ("reaching…") but let the state change arrive.

In World-Tree terms: your own ship/avatar is already locally-simulated (owner-driven) — that IS prediction with the reconciliation step vacuously true under a relay. The reconciliation machinery becomes mandatory the day a server starts second-guessing movement (collision, speed limits, anti-cheat).

## Interpolation & Extrapolation

**Render everyone else in the past — on purpose.** This is Valve's canonical entity interpolation, and it is the generalized form of the forge's ship-pose lerp.

- **The interpolation buffer:** don't render a remote entity at its latest received state; buffer the last few snapshots and render at `now − interp_delay`, where `interp_delay ≈ 2–3 × snapshot interval` (~100–200ms for 10–20Hz streams). You are then almost always *between two known snapshots* and can interpolate smoothly — jitter, reordering, and single lost packets disappear entirely, because you're playing back the past, not guessing the present.
- **Interpolate correctly:** lerp positions, **slerp/nlerp quaternions** (never lerp Euler angles across wrap), and if snapshots carry velocity, use **cubic Hermite** interpolation (position + velocity at both ends) — visibly rounder motion at low send rates for two extra values.
- **Extrapolation is the emergency, not the plan.** When the buffer runs dry (burst loss, tab throttled), you may dead-reckon forward along last velocity — but **cap it hard (~200–250ms)**, decay velocity toward zero as you go, and freeze (or fade) past the cap. Uncapped extrapolation is where remote players sprint through walls and snap back.
- **Phones make this non-optional:** mobile radios have jitter spikes of 100ms+; an adaptive buffer (widen on observed jitter, tighten when clean) is the difference between "smooth on wifi" and "smooth in a parking lot."
- **The tradeoff is honest:** interpolation adds `interp_delay` of extra latency to your *view of others*. That's the fee. Lag compensation (next) is how shooters refund it.

## Lag Compensation

Prediction fixes *your* latency; interpolation fixes *their* jitter; lag compensation fixes the collision of the two: **you aimed at where you saw them, which is the past.**

- **Server rewind (Valve-style):** the server keeps a short history (~1s) of everyone's positions per tick. When a hit-check arrives, the server reconstructs the world as the shooter *saw* it — `shot_time − shooter_interp_delay` — tests the hit there, then returns to the present. Shooters get what-you-see-is-what-you-hit.
- **The fairness trade, stated plainly:** the victim can be hit "after" reaching cover, by up to the shooter's latency — the classic "shot around the corner." The school's verdict: favor the shooter, because an unhittable target feels worse than an occasional corner death — but **cap rewind** (~200ms) so high-ping players can't weaponize their lag, and never rewind irreversibles (deaths, captures) — only the *test*, not the *world*.
- **Only for instantaneous contested checks.** Slow projectiles can just be simulated forward; cooperative interactions (touching a portal, watering a tree) don't need rewind at all — generous server-side radii are cheaper and kinder. The World-Tree needs none of this until genuinely adversarial fast-twitch checks exist; when they do, this requires a simulating server (model 2) — a relay cannot rewind what it never simulated.

## Interest Management

The scaling law: **bandwidth per client must be O(what-they-can-perceive), not O(world).** One-room-broadcast is O(N²) messages total — fine at 8 players, dead at 200.

- **Area of interest (AoI):** each client subscribes to a spatial neighborhood. Simplest robust structure: a **uniform grid of cells** (cell size ≈ view distance); you're subscribed to your cell + 8 neighbors (or 26 in 3D). For the GPS-anchored layer, **H3 hexagonal cells** are the natural fit — hierarchical (zoom = resolution), uniform-ish neighbors, and already aligned with the geo-door/pilgrimage vision.
- **Hysteresis on the boundary:** subscribe at radius R, unsubscribe at R + margin — otherwise a player pacing a cell edge generates subscribe/unsubscribe storms.
- **Relevancy is a set, and set-deltas are events:** when an entity *enters* your set you get a full spawn snapshot; while in-set, updates; when it *leaves*, an **explicit despawn**. Skipping the despawn is where ghost objects come from (see Failure Catalog).
- **Relevance is more than distance:** your party members, the thing you own, loud global events (a world boss, a council-fire bell) stay relevant at any range — a priority score, not a pure radius.
- **The path for the World-Tree:** room = one AoI cell is already the model (scapes are cells). The upgrade path is *sub-room* cells inside big scapes, then Colyseus rooms as cells with seamless handoff at boundaries (transfer ownership + replay kinded records for the new cell).

## Bandwidth Discipline

- **Delta compression:** never resend what didn't change. Per-field: send only dirty fields (a bitmask + values beats full records at high rates). Per-snapshot (Quake 3's model): send the diff against the **last snapshot the client acknowledged** — self-healing under loss, because the baseline is always something the client provably has.
- **Quantization:** full `float64` positions are a lie of precision. Positions → int16/int24 against cell origin (mm-to-cm precision is plenty); rotations → **smallest-three** quaternion (~29 bits) or 16-bit-per-component; velocities/healths → ranged ints. A pose that was 60 bytes of JSON becomes ~15 bytes binary. JSON is fine for the authored/persisted lane (sync-grammar's records); the high-rate pose lane is where binary (ArrayBuffer) pays.
- **Send-rate tiers by relevance:** near/interacting entities at 10–20Hz, mid-range at 5Hz, far silhouettes at 1Hz, off-set at 0. Distance-tiered rates routinely cut bandwidth 5–10× with zero perceived loss — the interpolation buffer hides the lower rates.
- **The 10Hz batching law:** coalesce everything outbound to a client into **one framed packet per tick** (10Hz baseline, 20Hz for hot lanes). Per-message overhead (WS framing, syscalls, radio wakeups on phones) dwarfs payload at high message counts; batching is the single cheapest server optimization that exists. Phones especially: fewer, fatter packets = less radio-on time = less battery and jitter.
- **Budget explicitly:** pick a per-client cap (say 20KB/s down for phones) and make the prioritizer (interest score × staleness) fill the budget, dropping the least-relevant staleness first. A budget you never wrote down is unlimited until the day it isn't.

## Reliability Layers

TCP-style reliable-ordered delivery is *wrong* for state: one lost packet stalls everything behind it (head-of-line blocking) while the network replays stale poses you no longer want. The school splits traffic by nature:

- **Reliable-ordered lane** — things that are *events*, where every one matters and order matters: chat, spawns/despawns, ownership grants, inventory, grammar records (`room-object-sync`). Loss here = permanent divergence.
- **Unreliable-sequenced lane** — things that are *streams*, where only the newest matters: poses, ink strokes in flight, analog inputs, voice. Rule: **stamp with a sequence number; receiver drops anything older than the newest seen.** A lost pose costs nothing — the next one supersedes it.
- **Over WebSocket** (the World-Tree today): WS is TCP — you get reliable-ordered whether you like it or not, and HOL blocking on a jittery phone link stalls poses behind a lost chat packet. Mitigate: keep the app-level split anyway (seq numbers + drop-stale on receive, aggressive coalescing so the retransmit queue stays shallow, never queue more than one un-sent pose per entity — replace, don't append).
- **Upgrade paths:** **WebRTC DataChannels** (`unreliable`, `maxRetransmits:0`) give true UDP-like lanes browser-to-server (Colyseus has transports) or P2P; **WebTransport** (HTTP/3 datagrams + streams) is the cleaner future — datagrams for poses, streams for events — Chrome/Edge/Firefox yes, Safari late. Pragmatic call: architect the two lanes *now* over WS; swap the unreliable lane's transport later without touching game code.

## Clock & Time

- **One authoritative clock: the server's.** Clients never trust `Date.now()` for anything shared (sync-grammar already learned this: wall clocks are not sequence numbers).
- **Offset estimation, NTP-lite:** client sends `t0`, server replies with `t_server`, client receives at `t1`. RTT = `t1 − t0`; estimated offset = `t_server + RTT/2 − t1`. Repeat periodically, keep a small sample window, take the **median** (or min-RTT sample) to reject jitter spikes; slew corrections gradually — never step time backward mid-play.
- **Ticks, not milliseconds:** the simulation advances in fixed ticks (server tick 10–30Hz; client render free-running). All shared timestamps are tick numbers; `interp_delay`, rewind windows, and input stamps are all denominated in ticks. Fixed timestep also keeps physics stable and is the precondition for any future determinism.
- **RTT is a live, per-client number** (measure via ping or ack round-trips, smooth with EWMA) — it feeds the interpolation buffer width, the lag-comp rewind amount, and the "this phone is struggling, drop its tier" decision.

## The Failure Catalog

- **Rubber-banding** — you move, then snap back. Cause: server corrections applied without replaying pending inputs (broken reconciliation), or server and client disagree on movement rules. Fix the replay loop; make client and server run *the same* movement code.
- **Teleport-on-join / entities snapping at spawn** — new joiner sees everyone at origin then popping to place. Cause: rendering entities before the first full snapshot, or interpolating from a zero-state. Fix: spawn invisible until the interp buffer has two snapshots.
- **Ghost objects from missed deletes** — the despawn was sent unreliably, or the entity left the relevancy set without an explicit leave event, or a disconnect skipped cleanup. Fix: deletes are ALWAYS reliable lane; relevancy-set exits emit explicit despawns; server sweeps orphans by owner-liveness. (Sync-grammar's `_releaseAllOwned` on disconnect is this law, already learned.)
- **The double-driver divergence trap** — two peers both simulating the same entity (both "helpfully" running the bot's wander loop, or two clients gripping one object). Worlds fork on frame one. One writer, enforced server-side — sync-grammar Law 6 is the local statute of this global law.
- **Jitter mistaken for lag** — players report "lag" on 60ms RTT. It's variance, not latency: the interp buffer is too tight. Widen adaptively; don't chase phantom server perf.
- **Extrapolation overshoot** — remote avatars gliding through walls during loss bursts, then snapping. Cap and decay (see above).
- **Update-order asymmetry** — entity A rendered from this tick, entity B from last tick, contact looks wrong. Render all remotes off the same buffered timestamp.
- **The full-state crutch** — "just resend everything each tick" works in dev, melts on real links, and hides every delta bug until launch. Budget from day one.

## The Ten Netcode Laws

1. **There is no shared present** — every technique is a chosen lie about time; choose per state-kind.
2. **Predict yourself; interpolate others; never predict others' intents.**
3. **Render remotes in the past, from a buffer** — smoothness is bought with ~100–200ms of their time, not yours.
4. **Extrapolation is capped emergency dead-reckoning, never the plan.**
5. **One writer per entity** — server, owner, or seed; never a chorus.
6. **Events ride reliable; streams ride newest-wins** — split every message type into one lane or the other, even over one TCP socket.
7. **Bandwidth is O(perceivable), not O(world)** — interest sets with hysteresis, explicit enter/exit.
8. **Never send what didn't change, at more precision than perception, faster than relevance demands** — delta, quantize, tier.
9. **One clock (the server's), one timestep (ticks), measured RTT everywhere.**
10. **Every packet can be the lost one** — design every message so the system heals when it never arrives.

## Applies To Our Stack

Concrete next steps for the ws fabric, in order of leverage:

1. **Sequence numbers on every ink/pose stream now** (Law 6's cheap half): sender stamps `seq`, receiver keeps `lastSeq[entityId]` and drops stale — protects against WS delivery weirdness through proxies AND is the prerequisite for a future unreliable transport. `_mvSeq` already exists for moves; extend the discipline to `ink` and `ship-pose`.
2. **Interp buffer for remote ships/avatars:** replace direct lerp-to-latest with a 2-snapshot buffer rendering at `now − 150ms` (adaptive per measured jitter). Generalizes the existing ship-pose lerp; kills phone jitter visibly. Cap extrapolation at 250ms with velocity decay.
3. **Server tick + batching:** coalesce all outbound per-client into one framed message at 10Hz (the batching law) — likely the single biggest server-cost and phone-battery win available today.
4. **Clock sync channel:** add a ping/offset exchange (median-of-5) so clients hold `serverNow()`; denominate ink TTLs and future timelines in server time.
5. **Interest cells for the dreamfield:** when any scape's population or object count makes broadcast heavy — grid cells (H3 for GPS-anchored scapes), subscribe cell+neighbors with hysteresis, explicit enter/exit records (reliable lane) with sync-grammar's kinded-replay as the enter-snapshot. The despawn-on-exit must be as reliable as the spawn.
6. **Colyseus zones when rooms outgrow:** Colyseus rooms become the AoI cells — its schema delta-sync gives per-field delta compression free, its room lifecycle gives join/leave events free; keep the `forgeobj/1` grammar as the payload so the record law survives the transport change. Migrate the contested lane (any future scored/adversarial play) to a simulating Colyseus room; leave the cooperative build fabric on the relay.
7. **Quantized binary pose lane (later):** when pose bandwidth matters on phones, move poses to ArrayBuffer — int16 positions vs cell origin, smallest-three rotation — behind the same `parse()` normalization so no game code changes.

**Division of law:** sync-grammar governs the *record* (what an object IS on the wire and how it regrows); netcode-craft governs the *stream* (how state feels simultaneous and scales). When they meet — e.g. a grip packet — the grammar defines the field, this skill defines its rate, lane, buffer, and clock.

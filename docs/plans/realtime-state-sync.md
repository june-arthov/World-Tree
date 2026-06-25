# Realtime & Local-First State Sync — Design Intent

> Status: **draft / intent** · Owner: Duke · Date: 2026-06-24
> Scope: the `web/` stack (SvelteKit + embedded Elysia + Postgres). Legacy
> Express/WS (`server/`, `public/`) is out of scope and untouched.
> Companion spec: [`docs/specs/crdt-merge.md`](../specs/crdt-merge.md) — the
> durable-state CRDT merge rules this plan's category-B state relies on.

## Goal

Local-first, peer-to-peer state sync for a social 3D space, with graceful
fallback to a server relay and durable persistence for offline / late-join.
Match Photon-class responsiveness for avatar motion using only browser-native
transport, and represent durable shared state as a verifiable, conflict-free,
signed log.

## Decisions locked

1. **Drop iroh (for now).** Browsers cannot open raw UDP sockets, so iroh's
   hole-punching cannot run in a tab — iroh's own docs: browser builds are a
   *"relay-only subset"*, *"all connections from browsers ... flow via a relay
   server."* Revisit iroh only if/when we ship a **native** client, where it
   becomes worthwhile (direct QUIC + a relay backbone).
2. **WebRTC DataChannels are the P2P transport** for everything peer-to-peer —
   both ephemeral and durable. NAT traversal uses our existing **coturn**
   (`:3478`/`:5349`, already serving WebRTC voice). A small **signaling**
   endpoint (in the Elysia app) brokers SDP/ICE at connection setup only.
3. **DreamBall is the durable state format.** We are its first real consumers;
   we extend it as needed (see "Asks for DreamBall").
4. **Persistence is split:** Postgres = system of record (signed action log +
   snapshots + key registry + offline sync); Redis = hot path (presence,
   pub/sub fan-out, signaling relay, cache). Ephemeral state persists to
   neither.

## The core split: ephemeral vs durable

These are different problems and use different machinery. Do not conflate them.

| | **Ephemeral** | **Durable** |
|---|---|---|
| examples | avatar pos/rot/anim, velocity; **kanban live-drag ghost** (where a peer is dragging a ticket); cursor/laser pointers | placed/moved/deleted objects, ownership, whiteboard strokes, **the actual kanban card move**, inventory, scene authoring |
| rate | 10–60 Hz | on commit |
| semantics | last-writer-wins, disposable | conflict-free merge + persistence |
| transport | **WebRTC DataChannel, unreliable + unordered** (`ordered:false, maxRetransmits:0`) | **WebRTC DataChannel, reliable + ordered** (or server relay) |
| state | in-memory only; next packet supersedes | DreamBall signed action DAG → merged snapshot |
| persistence | none | Postgres log + snapshot |
| CRDT? | no — signing every frame / tombstones would kill it | yes |

Key consequence: realtime avatar motion is a **netcode** problem (lossy
datagrams + client-side interpolation/prediction), *not* a CRDT problem. CRDTs
and DreamBall are for the durable world around the moving avatars.

## Identity & addressing

- Each user has a **DreamBall keypair**; the pubkey is their address.
- **Registry** lives in Postgres (`pubkeys(user_id, pubkey, created_at)`),
  extending the auth/users slice. Look up any user's pubkey to address them.
- "Dial by key" is real, but the *dialing* is WebRTC-signaled (exchange
  SDP/ICE once via the signaling endpoint), then data flows P2P. Fully
  serverless dialing is impossible in a browser; the signaling channel is also
  our natural server-fallback path.

## Transport detail

```
Peer A (browser) ──WebRTC DataChannels──> Peer B (browser)
  ├ ephemeral channel : unreliable, unordered   (motion, drag ghosts, cursors)
  └ durable channel   : reliable, ordered        (signed DreamBall actions)

NAT traversal : coturn (STUN/TURN), already running
Signaling     : WS endpoint in Elysia (SDP/ICE exchange at setup only)
Fallback      : if P2P fails (un-punchable NAT, peer offline) → relay durable
                actions through the server; ephemeral simply drops
Topology      : full mesh up to ~8 peers/room; SFU or server relay above that
```

## Durable state model (DreamBall + CRDT merge)

DreamBall already provides the hard substrate: signed, content-addressed
(Blake3), canonical dCBOR, **hash-linked `jelly.action` DAG** with parent-hash
ACKs (single-parent = linear, multi-parent = merge), an append-only ActionLog,
and one WASM that runs identically in browser and Bun. That is ~80% of a
verifiable distributed log.

What we build on top is the **deterministic conflict-free merge** — "our own
little CRDT" — per durable state type:

- **Object transforms / scalar props** → LWW-register, tie-broken by a
  **Hybrid Logical Clock (HLC)** stamped on each action.
- **Set membership ("which objects exist")** → OR-set (observed-remove), so
  concurrent add/delete don't resurrect or lose entries.
- **Ordered sequences (kanban column order, timeline)** → sequence CRDT
  (fractional indexing / RGA).

Folding rule: actions are appended to the DAG; a deterministic fold over the
DAG (respecting HLC + the per-type merge) produces the current snapshot.
Snapshots are materialized to Postgres periodically; the log remains the truth.

### Asks for DreamBall (we're the first consumer)

**Update — 0.1.0 / `ball/1` has landed and is vendored.** The wasm is wired into
`web/` (`web/src/lib/dreamball.ts`, `web/static/dreamball.wasm`, demo route at
`web/src/routes/dreamball/`; vanilla loader + demo in `public/vendor/`). Its
exports already include **authoring** — `mintDreamBall`, `signActionEnvelope`,
`hashBlake3`, `verifyMlDsa`, `growDreamBall`. So "action authoring in JS" is **no
longer an upstream blocker**: the binary can sign. The wrapper just doesn't expose
those yet, and their ABI is undocumented.

Full handoff + the ABI request live in
[`dreamball-asks.md`](./dreamball-asks.md). Narrowed asks:

- [ ] **🚧 ABI for the authoring exports** — `signActionEnvelope`,
      `mintDreamBall`, `hashBlake3` are typed `(...args: number[])` with no
      documented argument layout, result encoding, or key-handling protocol.
      This is now the single blocker for the kanban CRDT track; we write the JS
      wrapper once we have it.
- [ ] **Nested-slot decoder** — `parseBall` returns rich slots
      (`look/feel/act/memory/…`) as opaque `__cborTag` wrappers today. We need
      full structured decode so arbitrary CRDT-op field maps round-trip.
- [ ] **HLC (or Lamport) field** on `jelly.action` for LWW tie-breaking that
      composes with parent-hash causality (spec §3). Native field, or carried in
      the op payload for now?
- [ ] **Custom schemas** — how we register/use our own typed field sets
      (`crdt-op`, `object3d`, `kanban-card`) against DreamBall's schema layer.
- [ ] Confirm **dCBOR canonical-bytes parity** browser ↔ Bun so `content_hash`
      is identical across replicas.

Resolved by 0.1.0: JS authoring primitives (in the wasm); a pinned/vendored
release (`ball/1`, 178 KB, single host seam `env.getRandomBytes`).

## Persistence

```sql
-- system of record (Postgres)
pubkeys(user_id, pubkey, created_at)                       -- registry / addressing
actions(content_hash PK, scope, hlc, author_pubkey,        -- append-only signed log
        parent_hashes text[], cbor bytea, ts)
snapshots(scope PK, head_hashes text[], state bytea, updated_at)
-- optional: a JSONB projection column for querying into state
```

- **Postgres** (the slice we already stood up): append actions, fold to
  snapshots, query with SQL (objects in room X, by whom, when). Same
  Drizzle/migrations-only workflow.
- **Redis** (`:6379`): presence (online-pubkey set), pub/sub fan-out of actions
  to room subscribers, signaling relay, ephemeral cache, rate-limiting. Not a
  source of truth.

## Colyseus

Open-source (MIT); only Colyseus *Cloud* is paid — we self-host free on `:2567`
today. But it's **authoritative-server**, the opposite of local-first P2P, and
its current room is a stub. Plan: **retire it** for this design rather than
build on it. (Authoritative server stays a valid choice only if we later want
hard anti-cheat for a competitive mode.)

## Build plan

Two independent tracks; prove each cheaply before merging them.

### Track 1 — Durable-CRDT pipeline (start here: kanban)

Kanban is the ideal first durable slice: already in the app, low-frequency,
and card-order forces a real **sequence CRDT** — so it exercises the whole
durable stack without any realtime netcode.

1. `pubkeys` registry + DreamBall keypair per user (extends auth slice).
2. Model a kanban card-move as a signed `jelly.action`; append to the log.
3. Merge rules: OR-set for card existence, sequence CRDT for column order,
   LWW/HLC for card fields.
4. Persist log + snapshot in Postgres; sync via server (no P2P needed yet).
5. Verify: two clients make concurrent moves → deterministic, identical merge.

### Track 2 — WebRTC presence/movement spike (parallel)

1. Two browser tabs exchange position over an **unreliable** DataChannel via
   coturn + the signaling endpoint.
2. Client-side interpolation/prediction; measure latency (target: Photon-class).
3. Validate the pubkey-dial → signaling → P2P flow end to end.

### Track 3 — Converge

- Add **live-drag presence** to kanban: the drag *ghost* (where a peer is
  dragging, pre-commit) rides Track 2's **ephemeral** channel; the **commit**
  (the actual move) rides Track 1's **durable** path. This is the clean demo of
  both halves in one feature.
- Durable world objects (DreamBall/CRDT) ride the same WebRTC mesh, with server
  relay + Postgres as fallback/persistence.

## Open questions

- DreamBall packaging for `web/`: vendor `jelly.wasm` vs. published package?
- Snapshot cadence & compaction of the action log (when do we prune history?).
- Mesh→SFU threshold for larger rooms; do we ever need a server SFU?
- Server-relay fallback: reuse the legacy WS, or a dedicated relay in Elysia?
- Authorization: which pubkeys may write to a given `scope` (room/board)?
```

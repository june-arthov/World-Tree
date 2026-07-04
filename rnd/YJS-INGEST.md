# R&D — yjs/yjs (ingested, reconciled) — "conflict-free multiplayer object-sync"

> Ingested 2026-07-04 (read-only, via the repo — NOTHING installed). Source: `yjs/yjs` — a CRDT
> framework for real-time collaboration without merge conflicts. MIT. Chosen by the team to fill our
> honest OPEN gap: multiplayer object edits currently resolve by last-write-wins (arrival order), which
> can dupe or clobber on concurrent edits. This is the Keystone-3 "authoritative item transfer" need
> ([[dreamballs-master-keystones]]) stated precisely.

## The algorithm (what actually matters — take the concept, not the engine)
- **Lamport timestamps `{client, clock}`** uniquely identify every change and give a *deterministic* total
  order — the same everywhere, independent of network arrival. (Beats wall-clock LWW, which two devices
  disagree on.)
- **Add-wins semantics + intention preservation** — concurrent inserts both survive; deletes leave
  tombstones so a late edit can't wrongly resurrect a removed object.
- **State vectors + differential sync** — each peer encodes "next expected clock per client"; a rejoining
  peer requests only the delta it's missing (no full-scene resend).
- **Commutative, idempotent updates** — order-independent and replay-safe (apply the same update twice = no
  change). This is the property that kills dupes/lost-edits.
- **Awareness protocol is SEPARATE from the CRDT** — presence/cursors ride their own channel.

## The uncanny mirror + what we already got right
Our presence (`player-move`) is ALREADY separate from our object-sync (`room-object-sync`) — exactly yjs's
"awareness separate from CRDT" split. We validated that by accident. What we lack is the CRDT *merge* on the
object channel: `server/ws/handler.js` broadcasts object ops in arrival order (LWW), and `net.js`
`buildObjectSync` carries no logical clock. Two dreamers editing one scene can clobber each other.

## The answer: YES — nest the CRDT *concept*, refuse the runtime
Do NOT import the Yjs runtime / y-websocket / binary YATA encoding / the SaaS backends (Liveblocks/PartyKit)
— that's a whole engine + a JSON→binary rewrite of our protocol, and SaaS breaks sovereignty. Instead adopt
the **algorithmic minimum** on our existing JSON-over-WS:
1. **Lamport clock on every object op.** `net.js` stamps `{client, clock}` (clock = max-seen + 1) into
   `buildObjectSync`/`buildClaim`; `handler.js` relays it; receivers apply an op only if its `(clock, client)`
   beats the object's stored stamp → deterministic LWW-Element-Set (add-wins), same result on every device.
2. **Tombstones for deletes** so a late move can't resurrect a deleted object.
3. **State-vector-lite catch-up:** a rejoining peer sends its highest-seen clock; the host replays only newer
   object ops (we already resend live-objects on rejoin — add the clock filter).
This is ~a Lamport wrapper around the code we have — no new engine, no binary format.

## Verdict table
| yjs idea | ours today | action |
|---|---|---|
| Lamport `{client,clock}` deterministic order | LWW by WS arrival order | ✅ **build** — stamp object ops in net.js/handler.js |
| add-wins + tombstones | last op clobbers | ✅ build — LWW-Element-Set on object apply |
| state vector differential sync | full live-objects resend on rejoin | 🟡 build-lite — clock-filtered replay |
| awareness separate from CRDT | player-move separate from object-sync | ✅ already have it |
| Yjs runtime · y-websocket · binary YATA · SaaS backends | net.js JSON over our WS | ⛔ refuse — engine + rewrite + sovereignty |

## Refuse / reaffirm
Refuse the runtime/providers/binary encoding and every managed backend. Reaffirm: our WS + net.js + JSON is
the transport; we lift only the *algorithm* (Lamport order + add-wins), the smallest thing that makes
concurrent edits conflict-free. MIT — concept only.

## Next (buildable, needs a 2-client verify)
- Build the Lamport-clock object-sync in `public/farmforge/lib/net.js` (stamp) + `server/ws/handler.js`
  (relay + no-op) + the scapes' object-apply (compare stamps). Pure clock logic is node-testable; the real
  proof is **two devices editing one scene with no dupe/clobber** — the [[farmforge-mp-verified]] method
  (owner + MERLIN on two clients). Lock it with a net-contract-style test.
Ties [[dreamballs-master-keystones]] (Keystone-3), [[weave-codex]] (realtime layer), [[skygraph]] (shared graph edits).

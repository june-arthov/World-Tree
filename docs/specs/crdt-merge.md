# CRDT Merge Spec — Durable State Convergence

> Status: **spec / implementable** · Owner: Duke · Date: 2026-06-24
> Companion to [`docs/plans/realtime-state-sync.md`](../plans/realtime-state-sync.md).
> Scope: the durable (category-B) state of the `web/` stack. Ephemeral
> (category-A) state is explicitly **not** covered by CRDTs — see §10.

This spec defines a closed set of CRDT rules sufficient to implement
conflict-free convergence for World-Tree's durable state (3D scene objects,
kanban boards, timelines, inventory) on top of the DreamBall signed action DAG.
It is written to be implementable without further design decisions; every merge
function below is a join over a semilattice and is **commutative, associative,
and idempotent** (proof obligations in §14).

---

## 1. Design goals

- **Strong eventual consistency (SEC):** replicas that have applied the same set
  of operations are byte-identical, regardless of order or duplication.
- **No central authority required** for correctness (a server may *relay* and
  *persist*, but never *arbitrates*).
- **Signed & verifiable:** every operation is one DreamBall `jelly.action`
  (Blake3 content hash, dCBOR bytes, ML-DSA signature, parent-hash deps).
- **Order-independent merge:** correctness does **not** depend on causal
  delivery. The DAG's `parent_hashes` are used for HLC context and compaction,
  not as a delivery precondition. (This makes P2P gossip + late-join trivial.)
- **Closed type set:** five primitive CRDTs (§4) compose into every app object
  (§5). Rich text is delegated to Loro (§11).

## 2. Substrate (what DreamBall already provides)

| Need | Provided by DreamBall |
|---|---|
| Globally-unique op id | Blake3 `content_hash` of the canonical dCBOR action |
| Actor identity | author pubkey (ML-DSA) on the action |
| Causality / deps | `parent_hashes[]` (ACKs of prior heads) |
| Authenticity | per-action signature |
| Canonical bytes | dCBOR (so the same op hashes identically on every node) |

What this spec adds on top: an **HLC** stamp (§3), a **typed op payload** (§6),
and the **merge/fold** that turns the action set into a materialized snapshot
(§7). The HLC is the one field we ask DreamBall to carry natively
(see plan doc "Asks for DreamBall").

## 3. Identity, clocks, total order

### 3.1 Actor

`Actor = author pubkey bytes` (32-byte Blake3 fingerprint of the ML-DSA key).
Compared as unsigned big-endian byte strings.

### 3.2 Hybrid Logical Clock (HLC)

Each node keeps `hlc = { l: u64 /* ms */, c: u32 }`. Wall clock `pt()` is local
ms since epoch.

```
SEND / local event:
  l_old = hlc.l
  hlc.l = max(l_old, pt())
  hlc.c = (hlc.l == l_old) ? hlc.c + 1 : 0
  return { l: hlc.l, c: hlc.c }

RECEIVE op with rt = { l, c }:
  l_old = hlc.l
  hlc.l = max(l_old, rt.l, pt())
  if      hlc.l == l_old && hlc.l == rt.l: hlc.c = max(hlc.c, rt.c) + 1
  else if hlc.l == l_old:                  hlc.c = hlc.c + 1
  else if hlc.l == rt.l:                   hlc.c = rt.c + 1
  else:                                    hlc.c = 0
```

Bounded drift assumption: `|pt() - true time| < ε`. HLC guarantees that if op A
causally precedes B, then `hlc(A) < hlc(B)` lexicographically. CBOR encoding:
`[l, c]` (two unsigned ints).

### 3.3 Deterministic total order `≺`

For LWW tie-breaking we need a **total** order on operations, derived without
coordination:

```
key(op) = (op.hlc.l, op.hlc.c, op.actor, op.content_hash)   // lexicographic
a ≺ b  ⟺  key(a) < key(b)
```

`content_hash` as the final tiebreaker guarantees a unique winner even when two
actors emit at the same HLC with... impossible-equal pubkeys (defensive; pubkeys
already differ). "Last writer wins" = the `≺`-maximum.

## 4. Primitive CRDT catalog

Each primitive defines: **state**, **op(s)**, **merge** (join), and the
**materialization** read. All states form a join-semilattice under merge.

### 4.1 LWW-Register `Reg<T>`

Scalar values: transforms, names, colors, booleans, a fractional position key.

```
state  : { v: T, k: OrderKey }            // k = key(op) that set v
op      : LwwSet{ field, v }              // k is taken from the action's key()
merge   : (a, b) => a.k > b.k ? a : b     // ≺-max
read    : state.v
```

Commutative/assoc/idempotent: `max` over a total order. ∎

### 4.2 PN-Counter `Counter`

Quantities that increment/decrement (reaction counts, currency, HP).

```
state  : Map<Actor, { p: u64, n: u64 }>
op      : CounterAdd{ field, delta: i64 }   // applied to op.actor's slot
merge   : per-actor { p: max, n: max }      // but see note
read    : Σ p − Σ n  over all actors
```

Op-based realization over a dedup-by-`content_hash` log: each `CounterAdd` is
unique; value = Σ over all distinct add ops of (`delta>0 ? delta : 0`) into `p`
and (`delta<0 ? -delta : 0`) into `n`, grouped by actor. Idempotent because
the log dedups by content hash. ∎

### 4.3 OR-Set `ORSet<E>` (add-wins, observed-remove)

Membership where concurrent add+remove should keep the element (tags, members,
labels). Element identity `E` is app-defined (e.g. an EntityId or a string).

```
tag     = content_hash of the AddOp            // globally unique instance id
state   : Map<E, { live: Set<Tag>, dead: Set<Tag> }>
ops:
  SetAdd{ field, elem }                         // creates one tag (= this op's hash)
  SetRemove{ field, elem, tags: Tag[] }         // tags = all live tags of elem the
                                                 //   remover has observed
merge   : per-elem  live = (liveₐ ∪ live_b) ; dead = (deadₐ ∪ dead_b)
read    : { e | (live(e) \ dead(e)) ≠ ∅ }
```

Add-wins: a `SetRemove` only kills the tags it *names*; a concurrent `SetAdd`
mints a fresh tag the remover never saw, so the element survives. Union of
monotonically-growing tag sets ⇒ semilattice. ∎ Tombstones (`dead`) are GC'd at
causal stability (§9).

> Remove-wins variant (`RWSet`): symmetric — keep a `removed: Set<E>` grow-only
> set, element present iff added-and-not-in-removed. Use for "blocklist" style
> sets. Default is add-wins.

### 4.4 LWW-Map / OR-Map `Map<K, Field>`

An entity is a map of named fields, each field being one of the primitives
above (or a nested map). Two flavors:

- **LWW-Map** (fixed schema, e.g. a 3D object's known fields): keys are static;
  each value merges by its own field CRDT. No key tombstones needed.
- **OR-Map** (dynamic keys, e.g. user-defined props): key *existence* is an
  `ORSet<K>`; each present key's value merges by its field CRDT.

```
merge(a, b): for each key k in keys(a) ∪ keys(b):
               out[k] = fieldMerge(type(k), a[k], b[k])   // missing side = ⊥ (identity)
```

Associative/commutative because it's a pointwise product of semilattices. ∎

### 4.5 Sequence / Movable List `Seq` (the ordering primitive)

Requirement: insert, delete, **and move/reorder** existing items with stable
identity — kanban column order, cards within a column, scene child order,
timeline. We do **not** use RGA/causal-trees (move is not native and concurrent
move duplicates). Instead: **fractional indexing as an LWW position field**, the
"movable list" model.

- Each list *item* is an Entity with a stable `EntityId` and a field
  `pos: Reg<FracKey>` (an LWW-Register, §4.1).
- List membership is an `ORSet<EntityId>` (or a parent-ref, §5) — separate from
  order.
- **Order is derived**, not stored: `sort items by (pos.v, EntityId)`.

```
FracKey   : string, compared lexicographically (base-62 digits, Figma/JS
            "fractional-indexing" algorithm).
generateKeyBetween(a: FracKey|null, b: FracKey|null) -> FracKey   // strictly
            between; a=null = before first, b=null = after last.

insert(item, between a,b): SetAdd(members, item.id) ; LwwSet(item.pos,
            generateKeyBetween(a.pos, b.pos))
move(item, between a,b)  : LwwSet(item.pos, generateKeyBetween(a.pos, b.pos))
                           // move IS just an LWW position update — no tombstone
delete(item)             : SetRemove(members, item.id)
```

**Concurrent-insert collision:** two actors inserting between the same `a,b` may
generate equal `FracKey`s. The `(pos, EntityId)` sort key disambiguates
deterministically; visually both land adjacent (acceptable for coarse items like
cards — there is no character-interleave problem because items are atomic).
Optional: suffix the key with a short actor jitter to reduce ties.

**Key-length growth (rebalance).** Repeated inserts into the *same* gap make
`FracKey`s grow in length without bound (each `generateKeyBetween` adds digits).
This is a slow space leak on hot lists, not a correctness bug. Mitigation: a
periodic **rebalance** — re-emit `pos-set` ops assigning evenly-spaced fresh keys
to all items in current sort order (itself just LWW ops, so it converges).
Trigger on a max-key-length threshold per list. Pin one `generateKeyBetween`
implementation (§16) — the exact key bytes are part of convergence.

**Why this wins:** move = one LWW op (no delete+reinsert, no identity loss, no
tombstones), inserts are O(1), and the whole thing reduces to primitives we
already have (Reg + ORSet). Deletion leaves no sequence tombstone.

### 4.6 Tree / Move `Tree` (hierarchy)

For parent/child hierarchy where a node can be re-parented (scene graph nesting;
kanban card→column is the depth-1 case). Parent pointer is an LWW-Register
`parent: Reg<EntityId | null>`. Concurrency can create cycles (A→B and B→A
concurrently). Resolution on fold (Kleppmann "highly-available move"):

```
materialize tree:
  apply parent-set ops in ≺ order (ascending)
  before applying move(node → newParent):
     if newParent is a descendant of node (would form a cycle): SKIP this op
  (deterministic: same ≺ order on every replica ⇒ same skips ⇒ same tree)
```

For depth-1 collections (kanban) cycles are impossible, so `parent` is a plain
LWW-Register with no cycle pass. Implement the cycle pass only for the general
scene-graph case.

**Incremental-fold caveat.** The cycle-skip result is deterministic only over a
*full* re-fold in `≺` order (§7). A late-arriving op with a low HLC can change
which moves form cycles, so — unlike the lattice primitives — you **cannot**
simply merge one tree op into a loaded snapshot (§9). For the general scene-graph
tree, either (a) re-fold the tree view from the op set on each change, or (b)
adopt Kleppmann's do/undo/redo log for true incremental application. Depth-1
collections (kanban `parent`) are exempt: no cycles, so plain LWW incremental
merge is correct, and §9's incremental fold applies as written.

## 5. Entity & schema model

Every durable object is an **Entity**:

```
Entity = {
  id:    EntityId,            // = content_hash of its Create op (stable, unique)
  scope: ScopeId,            // room / board — the log partition
  type:  string,             // 'object3d' | 'kanban-card' | ... (drives schema)
  alive: Reg<bool>,          // lifecycle (delete = LwwSet alive=false), §8
  fields: Map<FieldName, Field>   // §4.4, typed per `type`'s schema
}
```

A **schema** maps a `type` to its field CRDTs. Example schemas in §17. Entities
live in a `scope`; a scope's snapshot is the merge of all its entities. Cross-
entity ordering/membership uses `ORSet` + `Seq` fields on a *container* entity
(e.g. a `column` entity owns an `ORSet<cardId>` and cards carry `pos`).

## 6. Operation format (one op = one `jelly.action`)

The action payload (dCBOR map, inside the signed `jelly.action`):

```
CrdtOp = {
  s:  ScopeId,            // scope
  e:  EntityId,           // target entity
  f:  FieldName | null,   // field (null for entity-level create/delete)
  o:  OpType,             // see below
  v:  CBOR | null,        // op-specific payload
  t:  [l, c],             // HLC stamp (§3.2)
}
// actor, deps(parent_hashes), content_hash, signature = jelly.action envelope
```

`OpType` ∈ `{ create, delete, lww-set, counter-add, set-add, set-remove,
pos-set, ref-set, text-update }`. Payload `v` per type:

| OpType | `v` |
|---|---|
| `create` | `{ type }` |
| `delete` | — (sets `alive=false`) |
| `lww-set` | `{ value }` |
| `counter-add` | `{ delta: i64 }` |
| `set-add` | `{ elem }`  (tag = this op's content_hash) |
| `set-remove` | `{ elem, tags: [hash…] }` |
| `pos-set` | `{ key: FracKey }`  (alias of lww-set on a `pos` field) |
| `ref-set` | `{ parent: EntityId\|null }` (lww-set on a `parent` field) |
| `text-update` | `{ loro: bytes }` (§11) |

## 7. Merge / fold algorithm

`foldScope(actions) -> Snapshot`. Deterministic; pure function of the *set* of
actions.

```
foldScope(actions):
  1. ops = dedupBy(actions, a => a.content_hash)        // idempotency
  2. ops = ops.filter(verifySignature)                  // drop forgeries
  3. group ops by (entity, field)
  4. for each entity:
       alive   = mergeReg(all 'delete'/'create' → alive ops)      // §8
       for each field f:
         out[f] = primitiveMerge(schema(entity.type, f), ops[entity,f])
  5. derive views:
       - sequences: for each container, sort members by (pos.v, id)
       - trees:     apply ref-set in ≺ order with cycle-skip (§4.6)
       - text:      Loro.import(all text-update bytes for field) (§11)
  6. return Snapshot{ scope, head_hashes = frontier(ops), entities }
```

`primitiveMerge` dispatches on the field's declared CRDT type and is a fold of
the per-field merge over `ops[entity,f]` (order-independent by §4). The result
is identical on every replica that has the same `ops` set ⇒ SEC.

Note: causal delivery is **not** required. Out-of-order or duplicated ops
converge because each primitive merge is a semilattice join. Deps are used only
to (a) seed HLC on receive and (b) compute causal stability for GC (§9).

**Canonical snapshot encoding (MUST).** Byte-equal snapshots across replicas
(required by §14) depend on the *encoder*, not just on convergent state. Before
dCBOR encoding, the serializer MUST impose a total order on every unordered
collection: OR-Set tag sets sorted by tag hash, map keys sorted by key bytes,
entities sorted by `EntityId`, per-actor counter slots sorted by actor. dCBOR
canonicalizes primitives and map-key order; collection *contents* ordering is the
implementer's responsibility. A snapshot encoder that isn't order-normalized will
hash differently on two replicas that hold identical logical state — silently
breaking the §14 convergence vectors.

## 8. Existence & deletion policy

Top-level lifecycle is an LWW-Register `alive: Reg<bool>`:

- `create` ⇒ `alive = true` (k = create op key).
- `delete` ⇒ `alive = false`.
- **Field edits never race `alive`.** A `delete` writes only the `alive`
  register; a concurrent field edit (e.g. `title`) lands on its own field and
  stays in the log, so a later un-delete restores the entity *with* that edit
  intact (§13.3). While `alive=false` the entity simply reads as hidden — there
  is no same-register conflict between delete and a field edit.
- **`alive` races are delete vs (un-)delete/create**, resolved by `≺`-max with a
  **delete-wins tie-break**: on the (astronomically rare) exact-HLC tie, `alive`
  merge prefers `false`; otherwise the higher-HLC write wins, so a later
  un-delete with higher HLC resurrects (the intended "undo delete"). This biases
  toward Figma-style "delete dominates a racing re-add."

Rationale: in spatial/board editors users expect delete to dominate a racing
edit (Figma semantics). This is a *policy* choice; switch to add-wins per-type
if a given collection wants resurrection-on-edit (e.g. "members" sets use
`ORSet` add-wins instead of an `alive` flag).

Deleted entities keep a tombstone (`id`, delete key) until causal stability
(§9), then drop.

## 9. Snapshots, causal stability, compaction & GC

- **Snapshot:** `foldScope` output materialized to Postgres
  `snapshots(scope, head_hashes, state, updated_at)`. A snapshot summarizes all
  ops causally ≤ `head_hashes`.
- **Incremental fold:** new ops merge into the loaded snapshot (every primitive
  supports `merge(snapshotState, newOp)`); no need to replay the whole log per
  change.
- **Causal stability:** an op is *stable* once every replica has it. For
  server-mediated sync the relay tracks each client's acked frontier; `stable =
  ⋂ frontiers` (greatest lower bound). For pure P2P, use a version-vector
  exchange or a conservative time window.
- **GC at stability:**
  - `ORSet.dead` tags older than the stable frontier → drop (can't be re-added).
  - deleted-entity tombstones older than stable → drop.
  - log actions ≤ stable → prune (the snapshot subsumes them).
  - `Seq` has **no** tombstones to GC (fractional-index advantage).
- Keep a safety window (e.g. last N days of log) regardless, for audit and
  late-joiners beyond the stable frontier (they bootstrap from snapshot + window;
  if older, snapshot-only).

## 10. Ephemeral boundary (NOT CRDTs)

Explicitly out of scope for convergence — see plan doc §2. Presence, drag
ghosts, cursors, laser pointers, and the live transform *during* a drag are
broadcast over the WebRTC **unreliable** channel as per-actor full-state at
10–30 Hz. Their "merge" is *last-received-wins by local wall clock, per actor,
with a TTL* (drop a peer's ghost after ~2 s of silence). They are never signed,
logged, or persisted. The **commit** of an ephemeral interaction emits exactly
one durable CRDT op (e.g. drag-end ⇒ one `pos-set`/`ref-set`).

## 11. Loro: role & embedding

Loro is a **full** CRDT library (Map, List, MovableList, Tree, Text, Counter) —
not text-only. We deliberately **do not** adopt it as the system CRDT, because:

1. We want each user change to be an individually **signed DreamBall action**,
   not Loro's internal batched op format.
2. We control determinism, the op schema, and the Postgres projection.
3. DreamBall is the substrate of record; Loro values ride *inside* it.

We **do** use Loro for **embedded rich text** (descriptions, notes, collab
documents), where its mature text RGA + cursor/anchor handling is worth reusing:

- A `text`-typed field's value is a **Loro document**. A `text-update` op
  carries Loro's exported update bytes (`doc.export({mode:'update', from})`).
- Field merge = `Loro.import(updates…)` — itself a CRDT merge, order-independent
  and idempotent (Loro dedups by its own op ids), so it satisfies §1/§14 as a
  black-box semilattice.
- Materialized value = the Loro snapshot (stored as `bytea`); read = `doc.toString()`
  or the structured value.

The field-type dispatch in `primitiveMerge` makes this swappable: if we later
want Loro to back lists/trees too, add a dispatch arm — the op envelope and
signing are unchanged.

## 12. Postgres mapping

Reuses the plan doc's tables:

```
actions(content_hash PK, scope, hlc_l, hlc_c, author_pubkey,
        parent_hashes text[], op_type, entity, field, cbor bytea, ts)
snapshots(scope PK, head_hashes text[], state bytea /* dCBOR */, updated_at)
pubkeys(user_id, pubkey, created_at)
```

- `actions` is the append-only signed log (one row per `jelly.action`). Indexed
  `(scope, hlc_l, hlc_c)` for ordered folds and `(scope, entity)` for entity
  queries.
- `snapshots.state` is the folded dCBOR (verifiable; the same bytes a browser
  would compute). Optional sibling `state_json jsonb` projection for SQL queries
  into state.
- Folds run server-side (Bun/Elysia) **and** client-side (same WASM logic) →
  identical snapshots (the DreamBall "one binary, two runtimes" property).

## 13. Worked examples

1. **Kanban move race.** A moves card C to column X; B moves C to column Y,
   concurrently. `C.parent` is `Reg<EntityId>`; both ops folded ⇒ `≺`-max wins.
   Every replica picks the same parent; `C.pos` (also LWW) likewise. Converges,
   no duplicate card.
2. **Concurrent insert.** A and B each insert a card between X and Y. Both
   `SetAdd` (distinct tags ⇒ both present) and both `pos-set` to keys between
   X,Y. Sort by `(pos, id)` ⇒ deterministic adjacent order on all replicas.
3. **Delete vs edit.** A deletes card C; B edits `C.title` concurrently.
   `alive` LWW with delete-wins ⇒ C hidden; B's title op stays in the log
   (resurrected intact if C is later un-deleted with higher HLC).
4. **Transform race (3D).** Two users set `object.transform`; LWW by HLC, both
   converge to the `≺`-max transform.
5. **Counter.** Two users +1 a reaction concurrently ⇒ distinct `counter-add`
   ops ⇒ sum = +2 (idempotent under redelivery).

## 14. Invariants & test vectors

Properties every implementation MUST pass (property tests + golden vectors):

- **Convergence (SEC):** for any permutation π of an op multiset S,
  `foldScope(π(S)) == foldScope(S)` (byte-equal snapshot dCBOR).
- **Idempotency:** `foldScope(S ∪ S) == foldScope(S)` (duplicate delivery).
- **Commutativity/Associativity:** `merge(a,b)==merge(b,a)`,
  `merge(merge(a,b),c)==merge(a,merge(b,c))` per primitive.
- **Determinism of derived views:** sequence sort and tree cycle-resolution are
  pure functions of the op set.

Golden vectors to ship under `fixtures/crdt/`: each is `{ ops: CrdtOp[],
expected_snapshot_blake3: hex }`. Minimum set: one per §13 example, plus an
empty-scope and a single-op scope. Generate the expected hash once from the
reference impl; CI re-folds in random order and asserts equality.

## 15. Implementation interfaces (TypeScript sketch)

```ts
type OrderKey = readonly [l: bigint, c: number, actor: Uint8Array, hash: Uint8Array];
type Hlc = { l: bigint; c: number };

type Field =
  | { t: 'reg';     v: unknown; k: OrderKey }
  | { t: 'counter'; perActor: Map<string, { p: bigint; n: bigint }> }
  | { t: 'orset';   live: Map<string, Set<string>>; dead: Map<string, Set<string>> }
  | { t: 'text';    loro: Uint8Array /* snapshot */ };

interface CrdtOp {
  s: string; e: string; f: string | null;
  o: 'create'|'delete'|'lww-set'|'counter-add'|'set-add'|'set-remove'
   | 'pos-set'|'ref-set'|'text-update';
  v: unknown; t: Hlc;
  actor: Uint8Array; deps: string[]; hash: string; // from jelly.action envelope
}

interface CrdtPrimitive<F extends Field> {
  empty(): F;
  apply(state: F, op: CrdtOp): F;     // fold one op  (merge with singleton)
  merge(a: F, b: F): F;               // join two states
  read(state: F): unknown;            // materialized value
}

interface Schema { fields: Record<string, Field['t'] | 'pos' | 'ref'>; }

function foldScope(actions: CrdtOp[], schemas: Record<string, Schema>): Snapshot;
```

The merge engine is `~5` primitive implementations + the `foldScope` driver +
the sequence/tree view derivation. Target: pure TS in `web/src/lib/crdt/`,
mirrored by the DreamBall WASM for server folds (or call the same WASM from Bun).

## 16. Open questions / decisions

- **HLC in DreamBall:** add `hlc:[l,c]` to `jelly.action` natively, or carry it
  in the `CrdtOp` payload? (Native is cleaner; payload unblocks us now.)
- **FracKey algorithm:** adopt the Figma `fractional-indexing` (base-62) impl,
  or LexoRank? Pick one and pin it (the key bytes are part of convergence).
- **Stability source:** server-tracked acked frontiers (simple, needs the relay)
  vs P2P version vectors (fully decentralized, more code). Start server-tracked.
- **Delete policy per collection:** `alive`-flag (delete-wins) vs `ORSet`
  membership (add-wins) — decide per `type` in its schema (§17).
- **Snapshot cadence:** every N ops or T seconds; and the retained log window.

## 17. Application schemas (concrete)

### 17.1 Kanban

```
board (Entity type='board')
  columns: Seq            // ORSet<columnId> members + per-column pos:Reg<FracKey>
column (Entity type='column')
  title:  Reg<string>
  pos:    Reg<FracKey>
  cards:  Seq             // ORSet<cardId> + per-card pos
card (Entity type='card')
  title:  Reg<string>
  body:   text (Loro)     // rich description
  pos:    Reg<FracKey>
  parent: ref (Reg<columnId>)   // moving columns = ref-set ; depth-1, no cycles
  alive:  Reg<bool>
```

Ephemeral overlay (NOT in CRDT): `drag-ghost{ actor, cardId, x, y }` over the
unreliable channel; on drop, emit one `pos-set` (+ `ref-set` if column changed).

### 17.2 3D scene object

```
object (Entity type='object3d')
  transform: Reg<{pos,rot,scale}>   // LWW by HLC
  props:     OR-Map                 // user-defined fields, each Reg/Counter/…
  parent:    ref (Reg<EntityId>)    // Tree with cycle-skip (§4.6) for nesting
  alive:     Reg<bool>
scene (Entity type='scene')
  children:  ORSet<objectId>        // membership (add-wins); order via per-object pos if needed
```

Ephemeral overlay: live `transform` stream during drag/grab over the unreliable
channel; on release, one `lww-set transform`.

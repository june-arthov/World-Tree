# SCENE LEDGER — non-destructive scene classification, versioning & rollback

Owner ask (master, 2026-07-18): a member tunes in on an **older** version of a scene, loads
media, and it **clashes** with the refined version. We need:

1. A **defined scene classification** — an *open sandbox* vs. a *named scene / scape / dreamball*
   that you create, name, and assign to a **team (or not)**.
2. **Lifecycle layers** — `started → doing → done` — so state is legible as it matures.
3. A **non-destructive composition system** with a **naming convention** and **provenance**:
   who did what, for how long.
4. **Rollback** — reconstruct/repair any earlier state of a scene/scape when an issue lands.

This plan builds on the seams that already exist. It does **not** reinvent the event log,
the kinded store, or System-B upload versions — it unifies them under one **generation counter**
and one **classification manifest**.

---

## Chosen policy (owner decisions, 2026-07-18)

- **Build order:** full design doc (this file) + bd epic/stones **before any code**. No code until approved.
- **Clash policy = WARN + ACCEPT.** A stale write is *accepted* (last-write-wins, generation bumps),
  but **both** the stale author and the room get a "you edited from an old version" signal, and the
  event is **recorded in provenance**. Non-blocking — no hard reject, no forced rebase. Rollback is
  the safety net if a warned clobber turns out to be wrong.

---

## Today's reality (from the system map)

Two scene systems coexist:

- **System A — live co-edit** (`public/forge/index.html` → WS `room-object-sync` → `server/ws/handler.js`
  → `kinded-objects.json` + append-only `events.jsonl`). Where members "tune in" and place media.
  - Persistence choke: `server/ws/kinded-store.js` `record()` (stamps `_s` = per-run sequence, `_v=1`).
  - History: `server/ws/eventlog.js` append-only JSONL (snapshot line + one event per reliable broadcast),
    rotates at 4MB. Audit/replay: `tools/replay.mjs`.
  - Conflict handling today: **last-write-wins**, softened by move-seq monotonicity, pen-holder
    ownership tokens (CA1), and exclusive claims (CA10). Tombstone laws prevent resurrection.
  - **GAP:** no persisted, restart-durable, *scene-level* version. `_s`/Lamport reset on process restart;
    the scenestate `hash` is content-based, not monotonic. So a stale client's write is accepted with
    **no signal** that it was authored off an old base. ← this is the reported bug.

- **System B — upload/publish** (`server/services/forge-ingest.js` → `/var/www/scenes/<id>/v<N>/`
  + `scenes.json`). Already has integer `version`, `versions[]`, `published`/`verified`, `dreamball_id`.
  This is the mature versioning surface; the live scene should *promote into* it, not duplicate it.

**Classification today:** none first-class. Room `meta.json` = `{name,slug,description,environment,
maxPlayers,password,ownerId,createdAt,playerCount}`. No `type`, `status`, `team`, or `sceneVersion`.
`treelens.js` DIMS already declares `provenance` + `state` (lifecycle: seed/pending/dispatched/done/…)
value sets — the natural registry for a `sceneType` dimension.

---

## The four layers

### Layer 1 — Classification manifest (scene identity)

Every forge namespace (`SCAPE = 'forge-' + sceneId`, `lobby` = the open sandbox) gets a **manifest**,
stored in room `meta.json` and reconciled with the System-B `scenes.json` record where one exists.

```jsonc
// meta.json — added fields
{
  "type":   "sandbox" | "scape" | "dreamball",   // classification
  "status": "started" | "doing" | "done" | "published",  // lifecycle
  "owner":  "<wt1 id>",        // creator
  "team":   ["<wt1 id>", ...], // [] = solo;  "sandbox" type ignores team (open)
  "gen":    0,                 // durable monotonic generation (Layer 2)
  "checkpoints": [],           // named freezes (Layer 3)
  "createdAt": <ts>, "updatedAt": <ts>
}
```

- **`type` semantics**
  - `sandbox` — the open lobby (`forge-lobby`). Anyone edits, ephemeral, not promoted to users. Default.
  - `scape` — a named, saved space. Owner + optional team. Has a lifecycle + version history.
  - `dreamball` — a scape that has been **published** to users (bridges to System-B `published:true`).
- **`status` semantics** — `started` (created, empty/rough) → `doing` (active build) → `done`
  (owner marks ready) → `published` (frozen version shipped to users). Transitions are owner/steward-gated.
- **Single source of truth:** register `sceneType` + reuse `state` in `server/lib/treelens.js` DIMS so every
  surface (forge UI, gallery, boop, classify) reads the same enum — mirrors how `classify.js` centralizes
  wish taxonomy.
- **Naming convention:** `<type>/<slug>@v<N>` for a promoted version (e.g. `scape/aurora-hall@v3`),
  `<type>/<slug>~live` for the working generation. Human label = manifest `name`.

### Layer 2 — Durable generation + warn-on-stale (the anti-clash core)

- **Persist `gen`** per scene, **restart-durable** (closes the `_s`-resets gap). `gen` bumps on every
  accepted kinded mutation. Stored in `meta.json` and surfaced by `GET /api/scenestate/:room`.
- **On WS join** (`handler.js` `room-joined`): include current `gen`. Client stores `baseGen`.
- **On every `room-object-sync` write:** client includes its `baseGen`. Server compares against the
  target object's last-changed generation (from the kinded record's `_s`/gen stamp):
  - object **unchanged** since author's `baseGen` → clean accept, bump `gen`, echo new `gen`.
  - object **changed by someone else** since `baseGen` → **WARN + ACCEPT** (per policy):
    - accept the write, bump `gen`,
    - emit a `stale-write` signal to the author **and** the previous editor (toast: "you edited
      *scape/aurora-hall* from v{baseGen}; it was at v{gen} — your change landed, but *X* had changed
      this object"),
    - append a `type:'stale-write'` provenance event to the log `{obj, by, baseGen, gen, prevBy}`.
- Client refreshes `baseGen` from every echo so it converges. Non-blocking: nobody is forced to rebase;
  rollback (Layer 4) repairs a bad warned clobber.

### Layer 3 — Non-destructive composition + checkpoints

- The append-only `events.jsonl` **is** the non-destructive history. Add **named checkpoints**:
  a `type:'checkpoint'` marker event `{gen, label, by, ts, status}` written when the owner marks a
  lifecycle transition or hits "save checkpoint". `snapshot + events up to checkpoint gen = that state.`
- **Promote (humans promote, per FORGE-RULES rule 4):** marking a scene `done` and hitting **Publish**
  freezes the current gen → writes a System-B `v<N>` via `forge-ingest.getNextVersion` (reuses existing
  versioning), flips `type→dreamball`/`status→published`, records the version↔gen link. Live editing
  continues on the next generation without disturbing the shipped version — this is what stops a member's
  live tinkering from clashing with what users see.
- Composition stays additive: checkpoints never delete history; a "done" checkpoint is just a promotable
  marker in the same log.

### Layer 4 — Rollback + provenance

- **Rollback** — `tools/rollback.mjs <slug> <gen>`: reuse `eventlog.replayKinded` to reconstruct the
  kinded map at `<gen>`, write it back as the live snapshot, and append a `type:'rollback' {to, from, by}`
  marker. **Forward history is preserved** (non-destructive — a rollback is itself a new event, so you can
  roll forward again). Owner/steward-gated. Optional forge UI: version list + "restore" button.
- **Provenance ledger** — fold `events.jsonl` by `from`: per-contributor `{edits, kindsTouched,
  firstTs, lastTs, activeSpan}` → "who did what, for how long." Expose `GET /api/scenestate/:room/contributors`.
  Cheap fold over the log we already keep; surfaces in forge as a contributor readout.

---

## Seams (where each layer attaches — from the map)

| Layer | Attach point |
|---|---|
| Durable gen stamp | `server/ws/kinded-store.js` `record()` (the single write choke) — make `_s`/gen restart-durable |
| gen on join / echo | `server/ws/handler.js` `room-joined` + `room-object-sync` re-broadcast |
| Read model | `server/services/scenestate.js` `assemble()`/`hash` — hang `gen`, `status`, `type` here |
| Manifest write | `server/services/rooms.js:30-40` (meta writer) + `:140` (scene save) |
| Checkpoints / rollback | `server/ws/eventlog.js` snapshot line + `tools/replay.mjs` (`replayKinded`) |
| Promote → version | `server/services/forge-ingest.js` `getNextVersion` + `versions[]` |
| Classification registry | `server/lib/treelens.js` DIMS — add `sceneType`, reuse `state` |
| Provenance | fold `events.jsonl` `{from,ts,type}` |

---

## Phasing (each phase = small, gated commits; server changes via `./safe-restart.sh`)

- **P1 — Anti-clash core.** Durable per-scene `gen` (restart-safe) at the kinded-store choke; `gen` in
  `room-joined`; `baseGen` on writes; WARN+ACCEPT on stale target + `stale-write` provenance event.
  *Ships the fix for the reported bug. No UI beyond the toast.*
- **P2 — Classification manifest.** `type`/`status`/`owner`/`team`/`gen` in meta; `sceneType` in treelens
  DIMS; scenestate exposes them; forge **"New Scene"** dialog (name · type · team · status) + "open sandbox"
  as the default `forge-lobby`.
- **P3 — Composition + promote.** Checkpoints in the log; lifecycle transitions (owner-gated);
  **Publish** (done → System-B `v<N>`, type→dreamball). Live gen continues past the frozen version.
- **P4 — Rollback + provenance.** `tools/rollback.mjs`; `GET /api/scenestate/:room/contributors`;
  forge version-list + restore button + contributor readout.

## Non-goals / guardrails
- Do **not** touch `web/`. Scope = `server/**` + `public/**` + `tools/**` + `rnd/**` only.
- Do not add a competing versioning scheme to System B — **reconcile** with its `version`/`versions[]`.
- Warn+accept only (no hard reject) per owner decision; revisit only if clobbers prove costly.
- Every phase: `./safe-restart.sh` for server changes, `/archimedes` before commit, verify live.

## Actor classification — HUMAN users vs AI BUILDERS (master, 2026-07-18)

The clash model has to know **who** is editing, not just when. Two actor classes with different rights:

- **Human user** — a person tuning in. Subject to the full warn-on-stale flow.
- **AI builder** — an agent (e.g. **Fable** on master's desktop building the ship-systems / NAVIGATORSTATIONS
  framework) that produces a whole coherent upgrade. **AI builders get FULL PERMISSION** and must be
  allowed to **finish their build uninterrupted** — their in-progress edits are a single deliberate pass,
  not a per-object clash. Treating an agent's build as a human "stale-copy clobber" and reverting it is a
  bug (this happened once: Fable's on-disk forge WIP was mistaken for a clobber and git-checked-out —
  recovered from `attic/`). Provenance already declares `provenance:['upload','forge','world-api','skill-cast',
  'agent','human']` in treelens — surface `agent` vs `human` as a first-class **actorType** on every edit.

Design consequences:
- Every write/record stamps `actorType` (human | agent) alongside the actor id. `_by` extends to `{id,type}`.
- A scene/scape can enter an **`agent-building` lock state** (lifecycle): while an AI builder holds it,
  the ledger records the pass as one unit and **suppresses cross-editor warnings against the agent** —
  others WAIT (or work in a copy) until the build lands and the agent releases. This is the source-file
  clobber (FORGE-RULES) and the runtime clash unified: *let the builder finish, then reconcile.*
- On reconciliation after an agent build, the ledger's checkpoints + provenance make it clear what the
  agent changed vs. what humans had — so fitting later work (e.g. SL-P1 client wiring into forge) happens
  **on top of** the finished build, never mid-flight.

## Open questions for master (before P2+)
- Team assignment source: reuse wt1 ids / handles from the identity join-table (bd `981`), or a simple
  owner+invite list for now?
- Who may promote/publish and rollback — owner only, or any steward token (CA1)?
- Should `sandbox` (`forge-lobby`) keep zero versioning (pure ephemeral), or also get checkpoints?

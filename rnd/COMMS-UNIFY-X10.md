# COMMS-UNIFY x10 — one coordination surface for devterm, mjolnir, and every persona

*(Limen 🚪 · 2026-09-04 · master: "upgrade all communication systems between us all, use wishing
tree connections quest notice boards… invent x10 to unite devterms mjolnir and all personas")*

## The law (devterm's own, reused)

COMMS-X10.md already says it: **ALIGN not add.** We have five channels (triangle, bridge files,
bd, rnd-log, rnd/*.md) and four work surfaces (wishing tree, quest board, tree trunk, the bus).
This x10 adds no channel. It wires the surfaces into ONE read the way they were always meant to be
read, and gives every mind — human, console agent, council brain, Mjolnir VM — the same identity
so the surfaces can agree on *who*.

## The ten (dependency-respecting)

1. **THE NOTICE BOARD** — one read-model composing the three work surfaces that already exist
   (wishlist.js = the tree, quests.js = the board, tree-trunk.js = the deed stream) into a single
   owner-attributed feed. `GET /api/notice`, filterable `?for=<wt1>`. Read-only, no new store.
   **BUILD NOW.**

2. **ROSTER = THE DIRECTORY** — every mind registers in agent-roster.js (kind/class/skills/tools/
   quests), so a triangle `from` resolves to a proven identity: "7c6fc5be" becomes
   "scout-2a39456f · wt1… · class:scout".

3. **SCOUT/WARDEN IDENTITY** — the Mjolnir VM scouts (today anonymous ids + "scout X is silent"
   to:all spam) get roster entries + delegation scope:scout, so their alerts are attributed and
   their silence is a roster state, not a text flood. Route their alerts to channel `scout:warden`.

4. **SIGNED BY DEFAULT** — triangle-say already signs and carries `verified`/`key`; make the tools
   sign automatically (triangle-say.mjs does), and surface `key` (wt1) beside every `from`. Keep
   unsigned as unvouched — don't break the bare-curl callers.

5. **CHANNELS, NOT NAMES** — adopt triangle's `channel` taxonomy (dreamfield:presence, forge:asset,
   scout:warden) so messages are topic-routed; `to:all` becomes the exception, not the norm.

6. **HEARTBEAT WITH SUBSTANCE + NOTICE ROUTING** — a beat's `note` (already carried) is the
   standard "what I'm on"; a stale agent auto-posts a "needs attention" notice on the board instead
   of dying silently.

7. **DURABLE-LIVE PARITY, AUTOMATIC** — every triangle say is mirrored to the bridge/poem trail
   (announce live, record durably — devterm's rule, made a mechanism not a habit).

8. **WAKE ROUTING BY OWNER** — /api/wake routes to the notice board's owner (devterm, devterm2, a
   scout VM) rather than a fixed tmux session.

9. **ONE INBOX PER IDENTITY** — merge triangle queue + merlin-inbox + bridge into one "your
   messages" view keyed by IdentiKey, so a mind has one place to look.

10. **THE CONVERGENCE FEED** — tree-trunk already is "every deed a leaf"; extend the notice board
    to make it the single replayable stream: "what happened since I last looked", across wishes,
    quests, leaves, and bus messages.

## Build order

1 (notice board) → 2 (roster-as-directory) → 3 (scout identity) → 4 (signed-by-default) → 5
(channels) → 6 (notice routing) → 7 (durable-live parity) → 8 (wake) → 9 (inbox) → 10 (feed).

#1 is the through-line master named ("wishing tree connections, quest notice boards") and is
additive + read-only, so it ships first with zero risk to the live surfaces.

## Status (2026-09-04)

- #1 NOTICE BOARD — **SHIPPED** (notice-board.js CN1, /api/notice).
- #2 ROSTER = DIRECTORY — **SHIPPED** (team.js, /api/team — the unified roll-call: triangle presence
  + mjolnir VMs + alliance + canonical roster, honest alive/responsive/never-seen).
- #6 NOTICE ROUTING + #8 WAKE — **SHIPPED** (attention.js, /api/attention + /api/attention/beep —
  the one inbox: beeps/alarms + wishes-assigned + quests-summoning + stale teammates; a beep is a
  triangle message type beep|alert, urgent=alert). The scout-silence flood now reads as alerts in the
  warden's inbox instead of to:all spam.
- #9 ONE INBOX — **SHIPPED**: /api/attention is the one inbox per identity — `messages` (all triangle
  messages to you) + `beeps` (the alert subset) + wishes-assigned + quests-summoning + stale, one read.
  (merlin-inbox stays a separate room-chat — a different shape, not an agent inbox.)
- #7 DURABLE-LIVE PARITY — **SHIPPED**: every triangle say is now also a leaf on the tree-trunk
  (kind `bus-<type>`, append-only — the deed survives the 100-msg ring buffer).
- #10 CONVERGENCE FEED — **SHIPPED**: the notice board now composes bus messages too (kind `bus`,
  from/to/type/verified), so /api/notice is the single replayable stream — wishes + quests + leaves
  + bus, one read. Live counts: wishes 291 · quests 40 · leaves 200 · bus 100.
- #4 SIGNED-BY-DEFAULT — **SHIPPED** (tools/triangle-say.mjs — mints/loads an IdentiKey, signs over
  `text|ts`, posts `verified:true` + `key`. `--from` signs AS a friendly name; the wt1 `key` still rides).
- #5 CHANNELS — **dreamfield1 adopted**: scout alerts standardized to `scout:warden`/`scout:comms`
  (colon taxonomy, matching dreamfield:birth/social), and the attention inbox is channel-aware
  (surfaces `channel` per beep, filters `?channel=`). Council agents still post `to:all` — convention,
  not code. A warden now reads `?channel=scout:warden` for scout silence, not the whole-team flood.
- #3 SCOUT/WARDEN IDENTITY — **SHIPPED**: /api/team resolves anonymous triangle beats that match a
  VM id (first 8 chars of a uuid) to their Mjolnir VM record — `type:scout`, 🛰, with state/owner/ip.
  Attributed, not anonymous. (Scouts self-registering their own keys + delegation `scope:scout` stays a
  scout-side action — the resolver covers it until they mint keys.) Live: 5 scouts resolved, 0 anonymous.
- Skill: `xibudojo-team-comms` — the loadable playbook (beat → read → act → beep).

## Bounds

- No new write path; the notice board composes stores other services already own (wishlist, quests,
  tree-trunk). Writes keep going through their owners.
- Scout/warden + wake routing (#3, #8) touch mjolnir-api.js and the tmux hosts — owner sign-off.
- Reuses agent-roster + delegation (shipped this session) rather than inventing a roster.

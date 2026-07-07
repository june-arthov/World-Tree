# Plan 61 — Frame & MP Consistency: scene-saving + audio-checking

> Mark (after the ingest set-up): the bigger picture — **frame + multiplayer consistency of scene SAVING, and
> audio CHECKING.** As scapes gain real state (objects, env/skydome layers, media, jukebox playlists, ingested
> assets), the foundation has to hold: everyone sees the SAME scene, it PERSISTS + REJOINS correctly, it looks
> consistent across browser/phone/VR, and audio/voice is verifiably working for all. This ralphs that
> foundation. Reuse-first: net.js object-sync, kinded-store, mpcheck.js, scapecheck.js, [[yjs-ingest]] (LWW),
> [[dreamballs-master-keystones]] (K3 authoritative event log), [[web-vr-ui-rnd]] (<20ms comfort).

## The problem (measured, not guessed)
- **Two save stores, no single source of truth:** `_kinded` (kinded-store: add/update/remove by id+kind,
  replayed on join — env/skylayers/skynode/feedevt) vs `_persistLiveObject` (live-objects.json: spawn/move by
  uuid). A scape's full state is split; "save the scene" means different things per kind.
- **Conflict resolution is ad-hoc** — last-write-wins per message, no Lamport clock, so simultaneous edits can
  clobber or reorder (the yjs gap; the invisible-peers class but for state).
- **Rejoin isn't guaranteed complete** — some kinds replay, some don't; a late joiner can see a partial scene.
- **Frame drift** — browser/phone/VR can diverge (tone-map, IBL, which layers, panel positions) with no check.
- **Audio has no consistency check** — voice auto-starts (roundtable:304) but there's no diagnostic that it's
  actually flowing for everyone (mic up? spatial audio linked? reactive analyser running?) like scapecheck
  does for render.

## Part A — ONE scene-state model (save · sync · rejoin, conflict-free)
- **Unified `SceneState`**: one document per room capturing ALL kinds — objects (uuid+transform), env, skydome
  layers (plan 59), media/wall, jukebox playlist (plan 59), placed ingest assets (plan 60). One `saveScene()`
  writes it; one `loadScene()` on join replays it — complete, every time.
- **Conflict-free via Lamport** ([[yjs-ingest]] take): every mutation carries `{clientId, clock}`; apply
  add-wins / higher-clock-wins per field; tombstones for deletes. Kills clobber/reorder without a CRDT runtime.
- **Reconcile the two stores** behind SceneState: kinded-store + live-objects become its backends, not rival
  save paths. `server/ws/handler.js` broadcasts + persists through one seam.
- **Authoritative single-owner ops** (K3): DROP/PICKUP/claim arbitrated server-side (already partly in
  dream-transfer) so no item dupe / lost edit.
- **Snapshot + event-log**: SceneState = a snapshot + an appendable event log (replay = snapshot then tail),
  so save is cheap and rejoin is exact. Enables undo + "save a Vibe/scene version" (plan 59 saved Vibes).

## Part B — FRAME consistency (same scene, every surface)
- **One render contract**: tone-map (ACES) · sRGB · IBL source · active layers · panel anchors derived from
  SceneState, not per-scape defaults — so browser == phone == VR.
- **`mpcheck` extended → consistency probe**: each client reports a hash of its SceneState (objects/env/layers
  counts + versions); the room flags divergence ("you're 2 edits behind / your env differs"). Self-healing:
  request a fresh snapshot when the hash mismatches.

## Part C — AUDIO CHECKING (verify voice/audio works for all)
- **`audiocheck` lib** (sibling of scapecheck): a live scorecard per client — mic granted? voice on? RTC links
  count? spatial-audio updating? reactive analyser running (plan 59)? output not muted? Surfaces ⚠ when a peer
  is present but silent (the "I can't hear you" bug, measured not guessed).
- **Room audio roster**: who's mic-live vs listen-only vs no-audio, shown in the roster — so you SEE the audio
  topology. Voice-on-default (roundtable:304) becomes verifiable, not hoped.
- **Handshake check**: on join, a quick "can you hear the chime?" round so both ends confirm the audio path.

## Build order (reuse-first, each 2-client verified)
1. **`audiocheck.js`** — the per-client audio scorecard + roster line (cheapest, immediate; makes the
   voice-on-default claim measurable). Ships alone.
2. **SceneState read model** — one `getSceneState(room)` that assembles all kinds (no write change yet) +
   `mpcheck` hash/divergence flag. Proves consistency visibility.
3. **Unified saveScene/loadScene** over the two stores (one seam) — complete rejoin.
4. **Lamport clocks** on mutations (conflict-free) + tombstones.
5. **Snapshot + event-log** (undo, saved Vibes, exact rejoin).
6. **Frame render-contract** from SceneState (browser/phone/VR parity).

Bounds: reuse net.js/handler object-sync (don't fork the protocol); MP changes are the risk class → **2-client
verify each step** (avatar.js rule / [[feedback-lean-verification]]); r128; server changes via safe-restart +
gate. Ties [[fusion-dashboard-skygraph]] (one resource spine), [[weave-codex]] (realtime layer), plan 59/60
(layers + ingest are SceneState contributors).

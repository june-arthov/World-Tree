# Plan 65 — 🤝 CO-ACTION · multiplayer consistency, sharing, collaboration
> The council's one-voice verdict (2026-07-08): co-presence exists, co-ACTION doesn't.
> "The soup is shared but the spoon is not." This plan builds the spoon.

## The industry survey (what the game world + OpenXR already learned, distilled)
**Ownership beats consensus.** Every shipped social-VR platform (VRChat, Rec Room, Roblox,
Horizon) converged on the same answer for object interaction: ONE writer per object at a time —
an ownership token, transferred on grab, arbitrated by an authority. Nobody ships distributed
consensus per frame; they ship "who holds the pen".
- VRChat: object ownership transfer + master-client arbitration.
- Roblox: per-part network ownership — the OWNER simulates physics, others interpolate.
- Rec Room: server-auth grabbables, instant local prediction, server echo reconciles.
- Unreal replication: authority + relevancy (only send what a client can perceive).
- Photon Fusion / Mirror: tick-based snapshots + client input prediction.
- GGPO rollback: for twitch combat only — overkill for a dojo; noted, refused.
- CRDT (yjs-class): right for PROPERTY edits (colors, text, layout) not for 60Hz poses —
  Lamport LWW + tombstones for the slow lane (plan 61 already designed this).
**OpenXR's lesson:** ONE pose snapshot per frame from the runtime (viewer + grip/aim spaces,
hand joints), sampled at display time — never mix estimates from different times (Dr XR's
"authoritative rig truth"). Our input.js/xr.h broadcast already rides this; formalize it.
**The consistency split (the key architectural move):**
  FAST lane (poses, grips): 15-20Hz unreliable-ish snapshots + interpolation buffer, owner-authoritative.
  SLOW lane (create/destroy/props): reliable ordered events + Lamport LWW + tombstones + replay.
  Audio state (audionodes/zones/radio/skylayers) is SLOW-lane data — it inherits consistency free.

## What we already hold (build on, never beside)
dream-transfer = authoritative single-owner pickup (Keystone-3, in handler.js) · kinded-store =
slow-lane persistence + late-join replay · per-scene animState filter = relevancy · avatar.js
interpPeer = snapshot interpolation · grab.js/handphysics (roundtable) = local grab mechanics ·
plan 61 = the LWW SceneState design (held ONLY on 2-client verify — facecheck pattern unblocks it)
· roomObjSeq = a per-room sequence counter already ticking.

## The stones (CA0-CA20, each: build → 2-client verify → commit)
- **CA0 objectcheck.mjs** — the harness FIRST (facecheck pattern): 2-3 headless clients assert
  grab/handoff/steal/release/late-join object truth. Nothing ships unverified.
- **CA1 OWNERSHIP GENERALIZED** — extend dream-transfer into `object-own` for ANY kinded object:
  request→grant/deny (server arbitrates, first-wins), auto-release on disconnect/leave,
  owner field rides the object record. The pen-holder law.
- **CA2 GRIP PACKETS (fast lane)** — lean owner-only stream while held:
  {id, pos, rot, vel?} at 15Hz piggybacked on player-move (no new socket); peers lerp with the
  same interp buffer avatars use. Release = final pose onto the SLOW lane (kinded update).
- **CA3 LOCAL PREDICTION** — grab feels INSTANT locally; server grant confirms or snaps back
  (Rec Room pattern). A denied steal wobbles the object gently — feedback, not silence.
- **CA4 HANDOFF** — offer/accept: owner extends (packet), receiver grabs → ownership transfers
  mid-air. Percy's "hand each other a stone", literally.
- **CA5 LWW SLOW LANE (plan 61 stones 3-6 land here)** — Lamport {client,clock} on kinded
  updates + tombstones for deletes + snapshot/event-log; reconcile kinded-store as the ONE store.
- **CA6 AUTHORITATIVE RIG SNAPSHOT** — one pose struct per frame (head+hands from the XR frame,
  same timestamp) → broadcast + local render from the SAME struct (Dr XR's stone, formalized in
  input.js/avatar.js).
- **CA7 CLOCK OFFSET** — server time in init; interp buffers keyed to server clock (kills the
  fast-machine-jitter drift).
- **CA8 RELEVANCY BUDGET** — per-scene filter (have) + distance cull for grip streams beyond
  ~40m; measured packet budget in scapecheck chip (▲pkt/s).
- **CA9 CO-GRIP (the honest version)** — industry truth: nobody ships true dual-authority
  physics. Primary owner stays authoritative; secondary grip sends influence (a force/offset
  packet) blended by the owner. Two dreamers carry the gate; one holds the pen.
- **CA10 SHARED SEATS** — seat points as ownable anchors (seating.js exists in roundtable) —
  sit tokens ride the same ownership lane.
- **CA11 WISH EMBODIMENT** — Percy's branch: a wish landing on the tree spawns a visible leaf
  (kinded, slow lane) any dreamer can touch to read — collaboration made touchable.
- **CA12 AUDIO CONSISTENCY PROOF** — audionodes/zones/radio state through CA5: two clients +
  late-joiner hear the SAME world (extend audiocheck: state-hash comparison across clients).
- **CA13 CONFLICT UX** — steal rules per kind (grabbables: steal allowed; seats: no; radio: DJ
  tier plan 63 E18); denied actions always FEEDBACK (toast/wobble), never silent.
- **CA14 OFFLINE/REJOIN GRACE** — owner drops → 5s grace (reconnect keeps grip) then release
  (deploy-survival integration).
- **CA15-20 (later ring)**: object voice-attach (grabbed audionode follows the hand) · shared
  drawing/whiteboard on LWW · physics handoff arcs (handphysics broadcast unified) · co-edit in
  /forge (Merlin's phase B rides THIS spine) · spectate-hands playback (record a jam session's
  object dance) · scale test 8+ clients headless.

## Verify pattern
objectcheck 2-3 clients per stone: grab→peers see held · steal denied→wobble · handoff→owner
flips · disconnect→auto-release · late-join→exact object truth (state-hash equal) · audio-hash
equal across clients (CA12). Console clean; packet budget within chip.

## Order
CA0→CA1→CA2→CA3 (the spoon exists) → CA4 (handing) → CA5 (the truth lane) → CA6-8 (drift
killers) → CA9-11 (the dance) → CA12 (audio proof) → rest as the loop allows.

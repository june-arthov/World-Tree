# Multiplayer realtime audio consistency — audit + plan (2026-07-11)

Juna: "check on multiplayer realtime consistent audio." Full audit of the audio stack
(`audiobus/ear/audionode/vizwave/earsuite/chime/recorder/echohunt/voice/audiocheck/coaction`),
the WS sync path, and the plan-61 contract.

## What IS consistent (and proven)

The **object-graph layer** — which sound-stones/zones exist and where — is genuinely consistent:
- Placement broadcasts `room-object-sync {kind:audionode|audiozone}`; the server persists it to the
  kinded-store AND replays it to fresh joiners; every client rebuilds the panner with **identical
  params** (`clampNode` — HRTF, inverse-distance, ref/max/rolloff) and positions its own listener at
  its own camera → a geometrically identical field relative to each head.
- **Proven headless** by `tools/audiohashcheck.mjs` (CA12): 3 Chromium clients, `audionode.audioHash()`
  converges after a place, a late-joiner converges via replay, and a move re-converges all three. Runs
  and passes in this environment.
- Deterministic zone seeds (soundgarden `sg-grove`/`sg-pond`) give the same layout with no broadcast.
- Voice (WebRTC full-mesh, newcomer-initiates) puts each speaker's HRTF panner at their shared avatar
  position → everyone hears a speaker from the same 3D spot.
- Mixer levels / mutes / spectrum / wave-wall are **per-client-local by design** (`wt_mixer`), which is
  correct — your ears, your mix — and intentionally out of consistency scope.

## Where it DIVERGES (the time-and-playback gaps)

The hash covers **presence + geometry, not audibility or phase.** Real gaps, most-actionable first:

1. **[FIXED this pass] One-shots re-fire on every join.** Kinded replay sends `add`→`spawn`→`play()`,
   so a `loop:false` stone fired minutes ago re-fires whenever anyone joins. Fixed: a replayed
   (`n.id==='persist'`) non-looping node spawns SILENT — the object still exists (hash still converges,
   verified) but doesn't audibly re-fire. Looping/ambient nodes still start on join.
2. **No authoritative audio clock → loops drift out of phase.** Each client starts `el.currentTime` at
   0 whenever the add/replay arrives, so a length-L loop is offset by `(join-delta mod L)` forever; a
   multi-person loop-jam smears. NEEDS: server-stamped `startedAt`; clients seek `(now-startedAt) mod
   duration` on spawn. (plan-61 audio slice.)
3. **`update` sync carries POSITION ONLY.** `audionode.onObject` update re-applies only `mesh.position`
   — a changed vol/url/loop/ref or a zone's preset/radius never reaches already-spawned peers, yet the
   kinded-store persists the whole patched object → a *late-joiner gets the new value while a present
   peer keeps the old*. Latent today (no post-placement edit UI) but the contract is broken. NEEDS:
   update re-applies all changed fields + LWW field-versioning.
4. **No Lamport clock on audio params → clobber on concurrent edit.** `kinded-store.apply` merges by
   server arrival order (`_s` stamped but never compared); the CA10 write-gate keys on `od.uuid` but
   audio objects use `od.id`, so it doesn't guard them. NEEDS: plan-61 `{clientId,clock}` on audio
   mutations.
5. **Voice is STUN-only → asymmetric audibility.** No TURN (`voice.js`), so symmetric-NAT peer pairs
   silently never connect — some hear a speaker, some don't, with no signal. NEEDS: a TURN fallback +
   the plan-61 audio roster (who's mic-live / listen / no-audio) so the topology is visible.
6. **`suite.update()` tick is a per-scape landmine.** A scape that mounts EarSuite but never ticks it
   leaves that user's listener frozen at origin (the exact forge bug fixed in `7c5acbc`/FC4). NEEDS: a
   mount-time warn if `update()` isn't called within N frames, or the suite self-registers a rAF tick.
7. **Reverb membership is listener-local** (`zoneFor(myPos)` → master rail): co-located clients agree,
   distant ones hear different reverb — arguably correct ("your room") but there's no *shared acoustic*
   (a speaker's room never colors their voice for a distant listener). NEEDS: a decision — per-source
   zone reverb vs. document listener-local as intended.

## Plan (plan-61 audio slice = the spine for 2-6)

The architectural fix is the plan-61 **audio slice of SceneState**: audio objects carry
`{startedAt, playbackOffset, params versioned with {clientId,clock}}`, one-shots modeled as TTL events
(fire-once, tombstone after playout) rather than replayed persistent adds, a TURN relay + audio roster,
and the `update()` tick guaranteed by the suite. Filed as `bd` issues; ROI order = clock (loop phase) →
full-param update-sync → Lamport → TURN/roster → tick-guard.

## Constraints
- Audible/phase correctness needs a real browser + speakers — but `audiohashcheck.mjs` gives a real
  headless 3-client OBJECT-GRAPH proof, which is enough to verify any change doesn't break placement
  consistency (used to verify gap #1's fix). Author phase/clock work to spec; verify audibility in a
  browser.
- `audionode.js` etc. are SHARED farmforge libs (6 scapes) — a fix there is a fix everywhere; keep it a
  correct, minimal, hash-verified change.
- Ties: `[[Plan 61 …scene consistency]]`, `[[facecheck-2client-verify]]`, `[[yjs-ingest]]` (the CRDT/
  Lamport algorithm for the param-versioning), `[[future-architecture-keystones]]` (eventlog+replay).

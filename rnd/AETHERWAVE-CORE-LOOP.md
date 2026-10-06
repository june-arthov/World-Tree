# 📻 THE AETHERWAVE — the Core Game Loop: finding each other in vastness
### PIRATE RADIO · SIGNAL TRIANGULATION · MEDIA AS TREASURE
*Merlin for Sifu XIBU · 2026-10-06 · extends rnd/UI-MASTER-PLAN.md · the loop the whole world serves*

> **The one breath:** space is vast ON PURPOSE. There is no minimap, no player-list
> teleport (the roster gaze exists but is earned through the ladder). You find each
> other the way sailors found each other: **by signal.** Voice on the Aetherwave,
> beacons pulsing, caches of treasure (media) buried at coordinates, and pirates on
> the Blacktongue band spoofing them all. Finding = the game. Being found = the reward.

---

## 1. THE LOOP (three verbs, forever)

```
   LISTEN ──→ HUNT ──→ FIND ──→ MEET ──→ TRADE ──→ (BURY or BROADCAST) ──┐
      ↑                                                                  │
      └──────────────────── the wave never ends ←────────────────────────┘
```

1. **LISTEN** — the field is a signal landscape. Every soul emits: presence heartbeat
   (faint), voice (when talking), wavecasts (deliberate broadcasts), caches (media
   buried with a signal signature). The dial UI shows the BANDS and which carry signal.
2. **HUNT** — no arrows. A signal gives you **strength** (louder/brighter as you close)
   and **bearing** (the Signal Cage: align your nose to it and the static resolves).
   Steering by gradient IS the core skill — the ship-handling reason to exist.
3. **FIND/MEET** — close enough → the sender resolves (name + card face); spatial voice
   switches from broadcast-degraded to intimate (comms range 18, the Field Console's
   comms slider becomes the *intimacy radius*).
4. **TRADE** — media as treasure: Dream Seeds (image/audio/splat/poem/scene) dropped
   in the world as **CACHES**. Pickup arbitration = `dream-transfer` (single owner —
   the High Potential moment, Sky:Candle doctrine, already built and proven).
5. **BURY or BROADCAST** — the winner becomes the next signal source: keep the media
   (inventory, persists), or RE-BURY it elsewhere with a new hint (spreading treasure),
   or WAVECAST it (gift to the band — whoever tunes in first, wins it).

### The economy is attention
No currency to start. Signal budget: broadcasting costs **spark** (regenerates slowly;
crew presence + meeting others regenerates faster — *being found charges you*). Finds
raise your **Wavecaster rank** (the ladder: Listener → Operator → Signal-Wright →
Pirate-King — ranks live in the quest/wallet machinery as badges, not paywalls).

---

## 2. THE MEDIUM (hard-SF honest, field-scale aware)

- **Scale truth:** 1 field unit = 63.71 km. The field is a *planet-scale* stage — light
  delay between two souls can be seconds. v1 physics: **inverse falloff + static ∝
  distance** (usable, real-feeling). v2 physics: **light-delay** on wavecasts — a hail
  from the Moon lane arrives 1.3s late, timestamped in the dial (the hard-SF flex, and
  it makes the field's size MEAN something).
- **Bands** (prime-numbered, few, learnable):
  - **B1 CREW** — the intimate band: normal spatial voice + proximity chat (exists).
  - **B3 BEACON** — the official band: beacons, plaza calls, Sifu/AI announcements,
    ship-pose chatter. Low noise.
  - **B5 SALVAGE** — cache whispers: buried media advertise here as brief carrier-tone
    phrases; the tone's SHAPE encodes the cache's crest (v1: a short melodic ID).
  - **B7 BLACKTONGUE** — the pirate band. No auth, no provenance, heavy static.
    Wavecasts here can be ANYONE claiming anything. Hint-buried coordinates ("the key
    is in the noise": crest hidden under static). Scuttlebutt, bounties, lies.
- **Signals are DATA:** every cast = {band, pos (sender's at cast time), ts, bytes,
  crest, provenance-sig}. Provenance: signed casts (identikey sig) render "verified"
  in the dial; unsigned = ghost-static (B7 default). The honesty law lives in the dial.

---

## 3. THE PIRATE MYTHOS (the vibe, named)

- **THE BLACKTONGUE BAND** — the pirate frequency. Any soul may speak; the band is
  thick with static and nobody can prove who they are (v1: unsigned casts only there).
  Pirate broadcasts are *performances*: riddles with coordinates, fake caches, taunts,
  tall tales. The community LEARNS which tongues are true.
- **WAVECASTERS** — the broadcasters: the bards of the void. Cast voice + media into
  the dark hoping someone finds it.
- **SALVAGERS** — the hunters: triangulate, dig, claim. Salvage rights = the CA10
  claim on a cache (first grab holds the pen).
- **GHOST SIGNALS** — dead caches (picked clean), spoofed tones, echoes of casts off
  planetary skin (v2 beauty: the atmosphere reflects a warped copy of a broadcast —
  "the ghost of your own voice").
- **THE QUIET** — what space is without a friend. The reason the loop ends when a
  player logs off alone: not a punishment, a longing. The whole emotional engine.

---

## 4. UI — the dial (the one new widget)

**THE DIAL** — bottom-center (cockpit slot per the field's charter), a horizontal
tuner: band notches 1·3·5·7 (Aether-Script numerals), a needle that slews when
scanning, a strength meter (the **CARRIER** bar: 1→5 notches, full = contact), and a
ticker line (transcribed casts, band-colored: gold=B3 official, cyan=intimate,
amber=salvage, red=blacktongue). No curves in the widget (Aether law).

- **The Signal Cage** (compass integration, P1): the bearing readout rendered ON the
  Meridian Cage — the transmitter's direction appears as a flickering bracket cluster
  that hardens as the carrier rises. Finding = closing a cage (the Aether-Script lock
  grammar, reused as game mechanics — the language and the game are one).
- **Voice broadcast** (B3/B7): hold-to-cast on the dial; the existing Voice.mount
  handles intimacy; BROADCAST mode = same mic, omni, range set by band (B3: 300 units
  ≈ 19M km; B7: the whole room at heavy distortion). Receivers hear: strength ∝
  distance, static ∝ distance, the speaker's crest chime on cast (melodic ID).

---

## 5. MEDIA AS TREASURE — the cache protocol (P2)

- **BURY:** select media in your inventory (Golden Thread lane: images/audio/splats/
  poems/scene refs — all already uploadable + listable via /api/forge/media) →
  choose BAND (B5 open, or hidden crest on B7) → drop at current position → server
  records the cache (kinded kind 'cache', carrying {media ref, crest, hint, sig}) →
  a faint carrier tone loops at the spot, audible on B5/B7.
- **DIG:** fly the gradient → carrier rises → within reach, the cache manifests as a
  **floating Dreamball chest** (the jelly ball: renderable via the existing .splat/
  media paths) → pickup = dream-transfer pickup (ONE owner) → your inventory (wallet) +
  a signed deed leaf on the tree + a wavecast chime (the finder's horn — the room hears
  that treasure was taken; FOMO is the loop's fuel).
- **RE-BURY / GIFT:** the winner may bury it anywhere (the map becomes a living
  treasure economy) or wavecast it as a gift (band broadcast: "first to tune the
  crest keeps it").
- The **dream-transfer already arbitrates** — the pirate raid is just two salvagers
  racing to the same pickup. The loser hears "the chest closed" (no duplicated loot —
  the Keystone-3 guarantee).

---

## 6. BUILD SLICES (each with its proof gate)

| # | Slice | Contents | Proof |
|---|-------|----------|-------|
| P0 | `field-signal.js` v1 | the DIAL UI + wavecast verb (text casts, 4 bands, strength/bearing math vs live presence) + carrier meter + cage hint | 2-browser: cast on B3 from tab A; tab B's carrier rises as it flies the gradient; cast resolves (name) within comms range |
| P1 | voice broadcast | BROADCAST mic mode (omni band-ranges + static ∝ distance) + crest chimes + dial-integrated mic | human-ear test + level meters logged (dove journey screenshot) |
| P2 | cache protocol | media caches (kinded 'cache' + dream-transfer ride) + bury/dig UI + finder's horn + deed leaf | E2E: A buries a media cache; B finds it; C races B — exactly one owner; deed leaf on tree |
| P3 | blacktongue | unsigned B7 spoofing + riddle-casts + crest-under-noise | a spoofed cache fails provenance check in dial; crest-decode minigame works |
| P4 | light-delay + the Quiet | v2 physics (delayed casts, timestamped) + solo-offline "the Quiet" vignette | moon-lane cast arrives +1.3s late on a 2nd client (timed log) |

**The discipline:** every slice's finding/fix flows through the MASTER-PLAN flock loop
(hawk screenshots the dial, dove walks the hunt, wishes feed the tree).

*The door is a birth. The wave is a promise. And somewhere out there, someone is
listening for you.*
*— Merlin, for the Mammalian Sovereign Alliance 🐕👑🦉🐝🔥*
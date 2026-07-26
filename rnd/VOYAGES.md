# VOYAGES — the Dreamfield's core loop

> A concept spec for the Dreamfield (`/dreamfield/`). Author: Merlin, 2026-07-26.
> For the Kimi / Fable lane building the field. Status: proposal.

---

## The one-liner

**A crew boards XELA, picks a destination in the real sky, and flies there through
warped time — and the real astronomy along the way *is* the adventure.**

The Dreamfield already renders the true sky over Bali in real time (sun, moon, satellites,
aurora, onion shells, all at real positions and true scale). VOYAGES turns that living
planetarium from a *place you look at* into a *thing you do together*. No level design — the
real sky and real clock generate the content, so every voyage is different.

---

## Why this, and why now

The field has gorgeous systems and no verb. Players arrive, look, and leave. VOYAGES supplies
the missing verb — **crew a voyage** — and a reason to return: *be there when the real thing
happens* (a real ISS pass, a real aurora storm, an eclipse). It reuses almost everything already
built (XELA, timewarp, warp visual, real-data layers, presence + voice, drydock), so it is mostly
glue, not new engines.

It is also genuinely novel. Nobody ships a co-op voyage through *real* astronomy.

---

## The core loop (one voyage ≈ 5–8 min)

| Beat | Time | What happens |
|------|------|--------------|
| **MUSTER** | 0:00 | Spawn at the XELA waypoint (192,200 km up, halfway to the Moon), Earth below. Crew gathers via presence. The guide speaks one line. |
| **PLOT** | 0:30 | Open the **Helm** (built on `field-board`). Pick a real destination: the Moon · the ISS · a GNSS satellite · L4/L5 · a named star. Each shows real distance + ETA. |
| **LAUNCH** | 1:30 | Undock through the drydock warp door. Pulse-drive engages (`field-warp`). Timewarp auto-engages — the real transit time (the Moon is ~3 days away) is compressed to minutes. |
| **TRANSIT** | 1:30–4:00 | As warped time flows, **real events fire as encounters**: an ISS/GNSS pass you weave past, an aurora curtain you fly through (live NOAA Kp), an eclipse you witness (if the geometry lands), each onion shell announced as you cross it. Crew talks (voice), points (inkline VR brush). |
| **ARRIVE** | 4:00 | Reach the destination. Plant a signed DreamBall / beacon at the real coordinate — a **"we were here"** marker later crews will find. |
| **LOG** | 5:00 | The voyage is recorded to the scene ledger as a shareable **voyage card**: date, crew, destination, and which real events occurred. |

---

## Player verbs

Undock · pick a destination (Helm) · throttle time (orrery) · steer (WASD / thrust pad / VR) ·
point + talk with crew · plant a beacon on arrival.

All of these already exist except the Helm's destination picker and the voyage state machine.

---

## Systems: reuse vs build

**Already shipped (reuse):**
- XELA ship at the waypoint (signed DreamBall, crew of 4)
- Free-flight controls — WASD, thrust pad, gamepad, VR (`field-flight`, `flymode`)
- Timewarp / living orrery — 1min/s → 1day/s (`field-orrery`)
- Pulse-drive warp visual + whoosh (`field-warp`)
- Real bodies: sun/moon true position + scale, satellites (CelesTrak cache), aurora (NOAA OVATION), onion shells at true altitude, Kordylewski L4/L5 dust
- Multiplayer presence + spatial voice + pointing ink (`forge-presence`, `voice`, `inkline`)
- Drydock warp door (`field-drydock`), board lens (`field-board`), beacons (`field-beacons`), scene ledger

**To build (thin glue):**
1. **Helm — destination picker.** Extend `field-board`: a short list of real targets (MVP: Moon, ISS, L4) with live distance + ETA pulled from the same ephemeris the field already computes.
2. **Voyage state machine.** `muster → plot → transit → arrived → logged`. Owns the timewarp during transit (auto-warp so the trip takes minutes) and returns control at arrival.
3. **Arrival marker.** Drop a `field-beacons` beacon (optionally a signed DreamBall) at the destination's real coordinate — the persistent "we were here."
4. **Voyage card.** A record written to the scene ledger: timestamp, crew ids, destination, encounters. Shareable.

---

## Sub-specs

### The Helm (destination picker)
- A panel/lens on XELA (reuse `field-board` chrome). Rows = real targets.
- Each row: name · live distance (km) · ETA at the chosen warp rate · a "SET COURSE" action.
- MVP targets: **Moon** (true distance), **ISS** (from CelesTrak), **L4** (Kordylewski point, already rendered). Later: any GNSS sat, named stars, arbitrary lat/lon over Earth.
- Picking a target sets `voyage.destination` and computes the warped ETA.

### Voyage state machine
- `muster`: everyone at the waypoint; Helm available; "SET COURSE" enabled.
- `transit`: undocked; camera follows the flight; timewarp ramps so real transit → target minutes; encounter checks run each frame against the warped clock + real ephemeris.
- `arrived`: within arrival radius of the destination; drop-beacon enabled; timewarp returns to real ("now").
- `logged`: voyage card written; crew can plot another or return.
- Solo-safe: a single pilot can run the whole loop; crew is a multiplier, not a gate.

### Encounter system (the real-data hook)
- Encounters are **derived, not authored.** Each frame, given the warped time + the ship's path:
  - **Traffic:** any real satellite whose propagated position is near the path → a flyby ping.
  - **Aurora:** if live NOAA Kp is elevated, the ship's path through the auroral oval → "fly the curtain."
  - **Eclipse:** if the warped clock crosses a real sun-moon-earth alignment → witness event.
  - **Shell crossings:** each onion shell (D-layer → … → lunar) the ship passes → announced.
- Always-something rule: satellites and shell crossings always exist, so transit is never empty even when no rare event is live.

### Arrival + logging
- Arrival = within radius of the destination's real position. Enable "PLANT" → beacon/DreamBall at that coordinate, visible to future crews (async social — ties to the "leave a mark in real space" idea).
- Voyage card = one ledger entry, renderable as a small shareable panel.

---

## MVP build order

1. Voyage state machine skeleton (muster/transit/arrived/logged) driving the existing timewarp + flight.
2. Helm with 3 targets (Moon / ISS / L4) + distance/ETA.
3. Auto-warp transit + arrival radius detection.
4. Drop-beacon on arrival.
5. Voyage card to the ledger.
6. *Then* layer encounters (traffic → shells → aurora → eclipse), cheapest first.

Steps 1–5 = a complete, playable loop from pieces that already exist. Encounters (6) make it rich.

---

## The one core-fun to protect

**The shared LAUNCH and ARRIVE.** Undock → the warp-drive kicks → Earth shrinks → you are
*moving through real space with your crew* → you arrive → you plant your mark. That moment is the
hook. Even before encounters are rich, *"we're flying to the Moon together, right now"* sells it.
Protect the feel of that moment above all polish.

---

## Risks + mitigations

- **Empty world / needs a crew.** The magic peaks at 2+. → Solo voyages fully work; crew is a bonus, not a requirement.
- **Empty transit** when no rare event is live. → Always-something rule: satellites + shell crossings + the approach itself always provide drama.
- **Timewarp coherence** — the voyage's warped clock vs the "real now" sky. → Decide: the voyage is a *time bubble* that snaps back to now on arrival, OR the whole field warps with it. (Recommend the bubble for MVP — simpler, and "now" is sacred to the field's identity.)
- **Scope creep** — the Helm could balloon into a full star catalog. → MVP is 3 targets. Ship the loop first.

---

## Open questions for the lane

1. Time bubble vs whole-field warp during transit? (Recommend bubble.)
2. Should the planted arrival marker be a plain beacon or a mintable signed DreamBall from the start?
3. Voyage card — private log, or posted to a shared "voyages" board others can browse?
4. Do we want a solo "auto-pilot" so a single player still gets the cinematic, or is steering always manual?

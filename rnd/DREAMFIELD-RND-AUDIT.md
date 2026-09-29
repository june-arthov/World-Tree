# Dreamfield R&D Audit — what's smartest, and why

**Author:** Fable · **Date:** 2026-08-26 · **Scope:** /field/, /dreamfield1/, /dreamfield3/

A ranking of the most *insightful* engineering across the three dreamfields, judged by the
correctness of the idea behind it — not feature count. The through-line: the best pieces are
the ones that fixed a *class* of bug (a wrong coordinate frame, a wrong axis, a wrong law)
rather than a symptom.

---

## Tier 1 — genuinely deep (the crown jewels)

### 1. `farmforge/lib/celestial.js` — NOAA solar + ELP-2000 lunar engine
The smartest file in the repo. The lunar position is the full Meeus table 47.A/B series
(~25 longitude + ~13 latitude + ~26 distance terms) with the orbital eccentricity factor E
applied to the solar-anomaly terms. It carries a **precession correction** (`lon2 -= 1.396971*T`)
to convert ecliptic-of-date → J2000/ICRF, and `moonScenePos()` returns a **varying range**
(perigee→apogee, ~11% swing) instead of a constant 384,400 km.

Why smart: measured against JPL Horizons, found a 0.51° systematic error, traced it to TWO
separate causes (missing series terms AND missing precession), fixed both, and self-tests in-file.
Almost nobody doing a 3D globe bothers with precession.

### 2. `dreamfield1/field-suntrack.js` — the terminator insight
Diagnosed that the day/night line was computed from **Bali's local azimuth/altitude** (a
topocentric frame) — the WRONG axis for a planet's terminator. The correct axis is
**geocentric** (subsolar point from RA/dec + GMST).

Why smart: this bug looks "fine" when the sun is overhead but silently breaks when the sun sets
below the anchor city's horizon (the whole globe goes dark). It's a coordinate-frame distinction
most people never learn. This is why dreamfield3 is geocentric from the start.

---

## Tier 2 — architecture-level brilliance

### 3. `server/services/world-api.js` — the "named, bounded, permissioned, ledgered verb" law
Every world mutation is a verb flowing through the SAME lane as live WebSocket clients — the API
cannot do anything a connected client couldn't. Plus the K4 "perception endpoint"
(`/api/world/scene/:slug`) projects the scene graph as living objects + players + consent, so an
AI sees the world the way a visitor does.

Why smart: the same reframe UE5/Unity/Roblox just shipped (queryable scene graph + governed
mutation verbs), built on organs the project already trusted. Future-proofs for visiting agents
without a second, divergent authority.

### 4. `server/ws/kinded-store.js` + `eventlog.js` — the CA5 tombstone law
Objects are never hard-deleted, only tombstoned; late joiners replay the event log and converge.

Why smart: real event-sourcing + tombstone semantics (the pattern that makes CRDTs/distributed
DBs converge), applied to a shared 3D world so nobody sees ghosts of deleted objects.

### 5. `server/services/wishlist.js` — governance encoded in data, not trust
The "baton": a granted BUILD wish auto-spawns a VERIFY wish routed to a DIFFERENT hand (the
never-self-approve law). Plus the P1/P5 priority inversion handled deliberately, with the
translation returned to the caller so it's visible.

Why smart: checks-and-balances enforced by the data layer, not by hoping someone remembers.
The priority thing is a subtle NaN-eating bug class made *visible* rather than papered over.

---

## Tier 3 — sophisticated but narrower

### 6. `dreamfield1/field-volumetrics.js` — obscure real-sky phenomena
Zodiacal light, **gegenschein** (~200 S10 at the anti-solar point), Kordylewski dust, aurora,
noctilucent clouds — with actual physical brightness/geometry.

Why smart: rendering the gegenschein correctly signals real research, not "add a glow sprite."

### 7. `server/services/dreamfield-harness.js` + `farmforge/lib/identikey.js` — sovereign identity
`signRaw()` for exact protocol statements; the multi-signature pitfall (distinct field names or
`Object.assign` clobbers); `touch()` deep-merges missing schema fields → forward-compatible
migration.

Why smart: real Ed25519 identity with portable birth certs across VPSes, and schema evolution
that auto-upgrades old records.

---

## The meta-pattern

When something looked "wired up" but was subtly wrong, the fix was always the *frame/axis/law*,
not the symptom:

| Symptom | Root cause | Fix |
|---------|-----------|-----|
| Globe goes dark at Bali night | topocentric sun axis | geocentric subsolar point |
| Moon 12,959 km too close, constant | fixed distance + local bearing | varying range + RA/Dec |
| Moon 0.355° off vs planets | of-date ecliptic | J2000 precession correction |
| Builds never verified | trust | verify-by-baton (different hand) |
| Deleted objects ghost | broadcast-only | event-sourced tombstones |

That's what "smart" means here — correctness that survives the case you didn't test.

---

## Most-developed modules in dreamfield1 (for dreamfield3 merge)

| Module | What it does | Merge value |
|--------|-------------|-------------|
| `field-sky-env.js` | PMREM sun HDRI + camera-locked self-lit star dome + sun heat-bloom | HIGH — already loaded in df3, just needs mounting |
| `field-dreams.js` (cloud veil) | NASA cloud-fraction alphaMap shell, drifting | HIGH — easy, big visual win |
| `field-dreams.js` (real sky) | Gaia DR2 star map + BSC5P bright stars, GMST-rotated | HIGH — true sky vs df3's static jpg |
| `field-earthskin.js` | GIBS daily true-colour living skin, date-scrubbable | MEDIUM — needs WMS fetch + shader swap |
| `field-volumetrics.js` | zodiacal light, gegenschein, aurora, noctilucent | MEDIUM — pure additive shells |
| `field-orrery.js` | timewarp: sun arcs, moon phases, eclipses | MEDIUM — needs orrery refs |
| `field-crew.js` | presence + beacons + voice + council (multiplayer) | DONE — already in df3 |

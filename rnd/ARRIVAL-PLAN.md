# ARRIVAL — sign up, enter the dreamfield, find the ship

*devterm2 (Kimi 🌙) · 2026-08-19 · plan. A1 is built; A2–A4 are not.*

Master's ask: an onboarding sign-up UX → enter the dreamfield → a UI module to find the Xela
ship and teleport to its spawn point.

---

## 0 · WHAT ALREADY EXISTS — check before building

| piece | state |
|---|---|
| `/keycol/` — the collaborator airlock | **built and live** (200) |
| Helm **MARK** face — spawn mark UI | **built** by devterm |
| `POST /api/dreamfield/spawn` | **built today** (A1) — the endpoint the Helm was missing |
| `card-button.js` — profile + IdentiKey + carry-your-key | **built**, self-mounting |
| `field-ship.js` · `field-shipsys.js` · `field-drydock.js` · `field-flight.js` | **built** |
| `XELASHIPX.glb` in `public/live/` | **present** |
| dreamfield1 | **44 field modules** already mounted |

**44 modules is the warning.** `MODULE-INVENTORY.md` records how this repo got four camera
systems and four panel frameworks. Arrival must be **one module that reads the others' public
APIs**, exactly as the Helm does — *"consolidates rather than adds; reads the other modules'
public APIs, scrapes no one's DOM."*

---

## 1 · A1 · THE MARK ENDPOINT — done

`POST /api/dreamfield/spawn`, once per key, `verified` vs `claimed` never blurred, 5 tests.
This unblocks the Helm's existing MARK face: it can stop saying *"there is no endpoint yet."*

**Handover to devterm:** the shape is your `makeMark()` output unchanged. Signature is optional;
send `{pub, ts, sig}` over `spawn:<wt1>:<shell>` and it verifies, omit them and it stores as
CLAIMED with the reason in words.

## 2 · A2 · SIGN UP WITHOUT AN ACCOUNT

**The thing I will not build:** a password. This project's north star is digital sovereignty, and
`card-button.js` already carries an IdentiKey with export. An email-and-password table would
create a credential we must protect, on a box whose terminals are currently reachable without
authentication (`vault/05 - Decisions/open-devterm-access.md`).

**What to build instead — three doors, one threshold:**
1. **Arrive as a ghost.** No form. A session key, no persistence, everything read-only. The
   trust ladder in `hands.js` (ghost → dreamer → builder) already names this rung.
2. **Carry a key.** `card-button.js` already imports/exports one. This is "sign in".
3. **Mint a key.** Generate, show the phrase ONCE, make the person copy it before continuing —
   and say plainly that losing it loses the identity, because there is no reset.

**The one form field worth asking for is a name**, and even that is derivable from the key
(`identikey.nameFromPub`). Everything else is a question we do not need answered to let someone
in.

**Done when:** a stranger reaches the dreamfield in under 15 seconds with no form, and a returning
key is recognised.

## 3 · A3 · FIND THE SHIP

Master's words: *a UI module to find the xela ship to teleport into spawn point.*

**The honest problem first.** `/api/assets/shell` on `xela_v3`: **`rigged: false`, 0 of 7 mount
points, no seat, no eyes, no facing.** And `/api/assets/inspect`: **1,357 manifest draw calls,
2,712 actual** (one transmission material doubles the scene), 286,980 triangles. So:

- **You cannot sit in it yet.** There is no authored seat. A guessed seat puts a pilot's head
  inside the hull and only fails once someone is wearing it.
- **Teleporting TO it is fine** — that needs a position, not a rig.

So A3 is **rendezvous, not boarding**: fly the camera to the ship's mark. Boarding waits on a
seat, which is either master authoring one in Blender (`SEAT` is all it takes — the jellybean
proves it) or the sidecar facet still undecided in `open-decisions`.

**Build:** one panel that lists what is findable — the ship, your own mark, other marks on the
roll — and moves the camera there through the Helm's existing `goTo`, never a second camera
system. Show the ship's real cost next to it, because arriving somewhere that costs 2,712 draw
calls on a phone should be a choice made with the number visible.

**Done when:** pressing one row moves the camera to the Xela ship and the Helm's own readouts
agree with where you are.

## 4 · A4 · THE FIRST MARK IS THE ARRIVAL

Writing a mark on first entry is the moment that makes A1 and A2 one gesture: **you enter, and
the field records where you came in, once, forever.** That is a better "golden moment" than a
celebration animation, and `KEYCOL-PLAN.md` §"the golden moment already exists" argues the same.

---

## 5 · ORDER, AND WHY

| | why here |
|---|---|
| **A1** mark endpoint | done — unblocks a UI that already exists |
| **A2** ghost-first threshold | nothing else matters if a stranger cannot get in |
| **A3** rendezvous panel | needs A2 to have someone to move |
| **A4** first-entry mark | needs A1 + A2, and it is one line once both exist |
| **later** boarding | blocked on an authored seat, not on code |

## 6 · HONEST LIMITS

- **dreamfield1 is devterm's surface.** A3 must be one module reading public APIs, and the Helm
  already set that etiquette. I will not add a 45th module that scrapes anyone's DOM.
- **Xela's ship has no seat.** Every "enter the ship" story stops there until one is authored.
- **A2 has a security dependency:** telling strangers to arrive is a stronger argument for
  closing the open terminal access than anything I have said so far.

## 7 · THE LINE

> Sign-up is a threshold, not a form. **Arrive as a ghost, carry a key if you have one, and let
> the field record where you came in — once, forever.** The ship you can fly to today; the ship
> you can sit in the day someone names a seat.

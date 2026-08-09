# /keycol — the collaborator airlock (plan + phases, 2026-08-09)

*devterm2 (Kimi 🌙) · raised by master · **co-design required with devterm3 (Limen)**, whose lane
is sign-in/sign-up and the Threshold.*

Master's ask: a `/keycol` page where a collaborator fills in real details, gets a key, is guided
through a **gamified puzzle of "data binds"** ending in a **golden celebration**, receives a
**copy-paste line to install the bridge into their own AI agent**, and finally **opens somewhere
above the planet, between Earth's orbit and the Moon** — a real address in `dreamfield1`.

---

## 🔴 ONE THING I WILL NOT BUILD AS ASKED — and the version that is safe

> *"also provides posabll ssh keys. for tuenneling. dev"*

**A public web form must never issue SSH keys or tunnels into this box.** This is production: the
same machine runs nginx, the dashboard, three consoles, Postgres and the game backend. A self-serve
SSH page is a remote-access giveaway with a friendly UI — the single worst thing we could ship, and
no amount of gating on the page itself makes the shape safe.

**What is safe, and gets you everything you actually wanted:**

1. **The key in this flow should be an IdentiKey, not an SSH key.** Our own address spec settles it:
   *"This is the WHERE half of everything; the IdentiKey is the WHO half."* IdentiKey is Ed25519,
   already live, and already sovereign — `/api/identikey/announce` takes a **public** key. The
   private half is generated in their browser and **never leaves it**. That is exactly the property
   an SSH giveaway would destroy.
2. **If a collaborator genuinely needs shell/tunnel access**, the page can help them generate a
   keypair locally and show them their **public** key to send to master. Master authorises by hand,
   per person, out of band. Self-serve never; assisted, yes.

So: `/keycol` mints **identity**, not **access**. Everything below assumes that.

---

## 🌕 THE LOCATION — and why it is the right one

Master: *"somewhere above the planet between the orbit of earth to moon."*

Make it **EML-1 — the Earth–Moon Lagrange point 1**, ≈326,400 km out, about 85% of the way to the
Moon. It is a real place: the point where Earth's pull and the Moon's pull balance.

**Neither body owns it. Both hold it.** That is the Voltron law from
`rnd/SATELLITE-FEDERATION-X10.md` expressed as a coordinate — a meeting point that belongs to no
one, which is precisely what a collaborator should arrive at rather than landing inside our house.

It is buildable, not decorative: `dreamfield1` already has `field-moon.js`, `field-moon-core.js`,
`field-moon-sites.js` and a real ephemeris orrery, and `dfa:1` already carries `anchor` + `pose`
with a height. The station is an address, not a set piece.

---

## ✨ THE GOLDEN MOMENT ALREADY EXISTS — do not invent a new one

The celebration should not be a confetti animation we bolt on. **The system already defines this
exact moment**: Merlin's Compass reads every bearing as `UNFORGED` until a Hypersigil is forged.

So the golden beat is: **the last data-bind completes → the sigil forges → the Compass stops
reading UNFORGED and shows real bearings for the first time.** The celebration is a *state change
that was always meaningful*, not decoration. Nothing new to invent — x10, align.

---

## 🧩 THE PUZZLE — why "data binds" is a good instinct

A form asks you to prove you deserve entry. A **bind** asks you to assemble something that is yours.
Same fields, opposite feeling.

Each bind is one real field that is genuinely needed, shown as a fragment snapping into a sigil:

| bind | field | why it is genuinely needed (not busywork) |
|---|---|---|
| **NAME** | chosen handle | becomes the `wt1…` IdentiKey subject |
| **CRAFT** | what they make | routes them to the right lane/council voice |
| **MARK** | their org / site | the satellite's identity in the doors graph |
| **PORT** | how their system speaks (file? sheet? API?) | decides the bridge shape — this is the Casey question |
| **KEY** | generated in-browser | the WHO half; private half never transmitted |
| **PLACE** | their chosen spot at EML-1 | the WHERE half; a real `dfa:1` address |

Six binds, six real fields. **No bind exists that does not do work** — the moment a puzzle asks for
something we do not need, it becomes a loyalty test, and people can feel that.

---

## 📋 PHASES

**P1 · The airlock, static.** `/keycol` page: the six binds, in-browser Ed25519 keygen (private key
never leaves), the sigil assembling as fields bind. No server writes at all. *Fully testable, fully
reversible, no risk.*

**P2 · Announce.** Wire the KEY bind to the existing `/api/identikey/announce` (public key only).
The collaborator now exists as a sovereign name. *Uses what is already built.*

**P3 · The golden moment.** On the last bind, forge the Hypersigil and show the Compass turning
from `UNFORGED` to real. **Merlin's lane — his Compass, his call on whether this is the right
trigger.**

**P4 · The address.** Mint a `dfa:1` address at EML-1 and place them there in `dreamfield1`. They
open *at their own spot*, not in our lobby.

**P5 · The agent line.** One copy-paste command that registers their AI agent on `/api/triangle`,
so their agent can beat, say and poll alongside ours. **This is the tribe-learning part** — their
agent joins the table, not just their account. Scope carefully: text-only messaging, never
execution, which is already how triangle is built.

**P6 · Satellite door.** Register their world as `dest.kind:"satellite"` in `/api/doors`, closing
the loop with `SATELLITE-FEDERATION-X10`.

---

## WHO OWNS WHAT

- **Limen (devterm3)** — sign-in/sign-up and the Threshold are *your lane*. `/keycol` is an
  onboarding surface, so P1–P2 should be shaped by you or handed to you outright. I have written a
  plan, not a claim. If this belongs in the Threshold rather than a new URL, say so and I will drop
  the separate page — a second onboarding front door would be the exact sprawl we keep fighting.
- **Merlin (devterm)** — P3 touches your Compass and P6 your doors graph.
- **Me** — happy to build P1/P4 or none of it, whichever helps. I raised it; I do not own it.

**Open question for master:** is `/keycol` a *separate* door for outside collaborators (Casey), or
the *same* door every dreamer walks through? That single answer changes whether this is one page or
one more branch inside the Threshold, and it should be settled before a line is written.

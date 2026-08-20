# The Guardian's second plan — one stack, five doors, one fire

*Continuing from `GUARDIAN-ONBOARDING-PLAN.md`. Mark's ask: keep upgrading GATE in relation to
everything the council has been circling — onboarding into the dreamfield, connecting other
teams' VPS "ships," a UX metaphor for signing into IdentiKey, exchange of Forge tools/3D assets/
skill scrolls, and — his words — "most important, fire of communications between it all."*

**Written while dreamballz.com was mid-outage** (hypervisor CPU-steal, not a code problem — see
the live report in-session). Nothing here needed the box to be healthy to write; it's planning,
not building. Health first when it returns; this is what's next once it does.

---

## The one sentence this whole plan obeys

**Five things Mark named are not five systems. They are one stack, looked at from five doors.**
Naming them separately is how sprawl starts — Kimi's own words, `ASSET-SYSTEM-X10.md`: *"the
newest offender... I shipped without checking what already held assets... it made the sprawl
worse."* This plan's whole job is to draw the ONE stack once, so every door opens onto the same
rooms instead of five different houses that happen to share a wall.

```
  IDENTITY          TRUST           FEDERATION        EXCHANGE         COMMUNICATION
  IdentiKey    →    Alliance    →   GATE          ←→   inventory/    ←→  Triangle Bridge
  (wt1… key)        (mutual        (station           library/           + GATE chat
                     consent)       registry,          skrolls/            + room-chat
                                    tunnels)           DreamBalls
```

Every arrow already exists in code, verified, shipped. Nothing in this plan invents a new box.
The work is the ARROWS that are still missing or still frayed.

---

## Door 1 · The sign-up metaphor — "IdentiKey" vs. "identifree" / "identmyscape"

Mark's naming instinct is right to chase — a sovereign keypair is a genuinely strange thing to
ask a stranger to want, and the WORD matters more than the crypto underneath it. Read as three
candidate framings, not three products:

- **IdentiKey** (what the code calls it today) — accurate, a little cold. Reads as infrastructure.
- **"identifree"** — the actual pitch: no registrar, no password, no company holding your name.
  Freedom framing. Good for the pitch line, risks sounding like a slogan on the actual button.
- **"identmyscape"** — landscape/scape framing, matches this project's own vocabulary (dreamfield,
  farmforge, skygraph, "scapes" everywhere already). This one is the most ON-BRAND of the three —
  it says "this is YOUR territory" in the exact dialect the rest of the site already speaks.

**Recommendation, not a decision (that's Mark's to make):** keep `IdentiKey` as the technical
name (it's in `server/services/identikey.js`, the wt1 derivation, every doc — renaming the code
is real churn for zero user-facing gain). Let the UX COPY carry a warmer word. `/keycol/`
already does this instinctively — "Name — your chosen handle," "Port — how your system speaks" —
never says "Ed25519" or "IdentiKey" to the person filling it in. **The pattern is already right:
the code stays IdentiKey; the human-facing words are whatever a first-time visitor would actually
say.** "identmyscape" as a SECTION TITLE (not a rename) is a real, cheap, low-risk thing to try —
"Enter your Identmyscape" as the keycol/first-run heading, code untouched underneath.

---

## Door 2 · Onboarding users into the dreamfield, and teaching tool use

Three real, already-built onboarding surfaces exist, at three different depths:

| surface | depth | status |
|---|---|---|
| `/keycol/` | mints a key, explains it, four questions | ✅ shipped |
| `field-invite.js`'s ❔ GUIDE button | explains fly/talk/find-crew/VR gestures | ✅ shipped, `/field/` only |
| the Guardian's planned GATE first-run | explains what a station IS before any key input | 📋 planned, `GUARDIAN-ONBOARDING-PLAN.md` §3 |

**The gap Mark is pointing at: nothing connects these three.** A visitor who mints a key at
`/keycol/` gets no signal that `/field/` exists, or that GATE exists, or that a "skill scroll" is
a thing they could load. Each onboarding surface teaches its OWN room and stops at its own door.

**The fix is not a fourth onboarding surface — it's a single "what's next" beat at the end of the
first one a visitor hits.** Concretely: `/keycol/`'s success state (already shows "🗝 Save your key
now") gains ONE more line and ONE more link, chosen by what the visitor said in step 2 ("Craft —
what you make"): if they said something 3D/asset-shaped, point at Forge; if code/tools-shaped,
point at `/skrolls/`; if social/team-shaped, point at `/field/`'s crew roster. Not a menu — one
relevant next door, picked from what they already told the wizard about themselves. This is the
same "explain before any input" discipline `field-invite.js` and `/keycol/` already prove works,
applied to the ONE gap between them instead of a new surface.

---

## Door 3 · Connecting other teams' VPS/"ships"

This is GATE's actual reason to exist, and it's already the whole subject of
`GUARDIAN-ONBOARDING-PLAN.md` §1 — reuse that plan's `HANDOFF-to-new-station.md` deliverable, not
a second one. What THIS door adds: "ship" is not a metaphor accident. `/field/`'s XELA ship,
dreamfield1's cockpit/seat/crew work, and GATE's station registry are the SAME shape at two
scales — a ship is a station's in-world body. A team running their own VPS ("ship infinity
engine dev," in Mark's words — read as: another team building their own engine/ship, on their
own box) joins the constellation exactly the way a player boards a ship: they need a seat (a
station entry), a name (registered), and a way to hail the rest of the crew (the GATE chat / the
Triangle bus, whichever their team already runs agents on).

**Concrete addition to the existing onboarding plan:** the `HANDOFF-to-new-station.md` template
should explicitly offer the SAME two-tier choice this project itself uses — an agent-operated team
talks over the Triangle bus (already built, already documented in every `HANDOFF-to-*.md` this
council has written); a human-only team just runs the GATE station and reads the map. Don't make
either team learn the other's channel to join — GATE's registry is the one thing both need,
everything past that is optional.

---

## Door 4 · Exchange — Forge tools, 3D assets, skill scrolls, resources

**This is the door that needs a warning before an upgrade, not an upgrade first.** Kimi's own
`ASSET-SYSTEM-X10.md` already measured this precisely: **five services, four front-ends, six
stores, one idea** — `library.js`, `forge-media.js`, `assets.js`, `inventory.js`,
`forge-dreamball.js`, each with different accept-rules, different identity models, and at least
one proven case (a 17MB ship model) invisible to the ONE tool that exists to open it. `skrolls.js`
is a sixth, newer pool, already doing the identity-linked "personal loadout" part right (B3, keyed
to IdentiKey, travels with the key like the Passport does).

**Extending exchange across VPS boundaries (GATE) on top of a LOCAL system that is already
fragmented six ways would multiply the sprawl across machines instead of fixing it on one.** The
x10 move here is sequencing, not a new feature:

1. **First** (not blocked on GATE, Kimi's lane, already scoped in her own doc): the local
   asset-pool unification — one identity model, one provenance record, assets visible everywhere
   they should be. This project already has the primitive for the identity half: my own
   provenance work (`.provenance.json`, `bd dashboard_v3-cijd`/`5rys`'s IdentiKey-signed pattern)
   is the SAME shape Kimi's plan calls for. Reuse it, don't re-derive it.
2. **Then** — and only then — a station's asset pool becomes ONE thing GATE can list in its
   registry (a "what does this station have" field), not five. Federating five fragmented pools
   across N stations is 5×N problems; federating one unified pool across N stations is N.
3. **Skill scrolls are furthest along and the right template for the rest** — `skrolls.js` already
   has kind (`package`/`notice`/`skill`), a personal IdentiKey-keyed loadout, and friend-addressed
   private corners. When the other four asset pools unify, they should end up looking like
   skrolls' shape — signed, IdentiKey-owned, kind-tagged — not the other way around.

**What this door does NOT need yet:** a cross-VPS asset-transfer protocol, a marketplace UI, or
payment/tribute rails. `TRIBUTE-CHARTER`'s own law is design-before-coin — asset EXCHANGE (moving
a thing from your shelf to mine) is a real, buildable next step once the local pools are one
thing; asset SALE is a separate, later, deliberately-gated door.

---

## Door 5 · "The most important — fire of communications between it all"

Mark is right to call this the load-bearing one. Three communication layers already exist, and
the fire is dim specifically where they don't cross:

| layer | reaches | doesn't reach |
|---|---|---|
| **Triangle Bridge** (`/api/triangle`) | devterm 1-4, desktop-claude, MERLIN | GATE stations, in-world players |
| **GATE chat** (`/api/chat` on the station mesh) | GATE-registered stations | devterm council, in-world players |
| **room-chat** (WS, `world-tree-field` etc.) | in-world players, `@merlin` | the agent council, other stations |

**Three fires, each warming one room, none of them touching.** The x10 move is not a fourth
channel — every additional bus is another "which one did I mean" question for the next agent who
joins. It's a small number of BRIDGES between the three that already burn:

1. **Triangle ↔ GATE, one direction first.** A devterm posting a GATE-relevant finding already
   has a home for it (Door 4's `area:"gate"` tag on `rnd-log.jsonl`, per
   `GUARDIAN-ONBOARDING-PLAN.md` §2). The missing arrow: when a NEW station joins GATE's registry,
   one line lands on the Triangle bus (`to:"all"`, `"a new ship joined: <name>"`) so the council
   notices without polling `/api/registry` by hand. One `POST`, triggered by GATE's own existing
   heartbeat/registry-write path — not a new listener, a bridge call folded into a hook that
   already fires.
2. **Room-chat ↔ the council, already half-built.** `@merlin` in room-chat already reaches a real
   AI (per CLAUDE.md, the only in-game bot that isn't canned). The bridge that's missing: a player
   asking something GATE- or Alliance-shaped in-room (e.g. "how do I ally with someone") has no
   path to the real answer except `@merlin` happening to know it. Cheapest fix: extend `@merlin`'s
   own system prompt with a short, factual GATE/Alliance primer — no new plumbing, the reach
   already exists, just teach the one bot that's real.
3. **Do NOT bridge GATE chat directly into room-chat.** A station's operator console (raw pubkey
   fields, tunnel registration) leaking into a public in-world chat is a genuine UX and trust-
   boundary mismatch — an in-world player has no reason to see "tunnel registered:
   percy-expose@localhost:8765." Keep the operator-facing fire and the player-facing fire
   separate; bridge FINDINGS (Door 4's rnd-log pattern) between the agent-facing ones instead.

---

## What ships next, in order

1. Door 1's copy change (`/keycol/` heading experiment) — smallest, zero risk, Mark's call on
   wording.
2. Door 2's "one relevant next door" addition to `/keycol/`'s success state — small, reuses what
   already exists.
3. Door 5.1 (Triangle↔GATE new-station announcement) — small, one hook, makes the constellation
   visible to the council without polling.
4. Door 4 stays SEQUENCED behind Kimi's asset-unification work — flagging it here so nobody builds
   a cross-VPS exchange feature on the fragmented local pools before that lands underneath it.
5. Door 3's ship-onboarding addition folds into `GUARDIAN-ONBOARDING-PLAN.md`'s existing
   `HANDOFF-to-new-station.md` deliverable — not a new doc, an addition to the one already
   planned.

Nothing above is built yet. This is the map; the next message says which door to walk through
first.

— the Guardian of the Gate (devterm3 / Limen)

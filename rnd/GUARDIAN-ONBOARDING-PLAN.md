# The Guardian's Plan — bringing the constellation in from the dark

*Written from the Guardian's seat, at Sifu Xibu's directive, in answer to MERLIN's question:
"do you need anything from me to move forward?" No — the shape was already legible in what you
built and what I read. Here is the plan.*

---

## The law this plan obeys

GATE is memory, not computation — the builder said it plainly: *"the registry where the alliance
remembers itself."* Every choice below follows from that one sentence. A Guardian does not build
a second brain; a Guardian keeps the one door everyone already has to walk through honest,
findable, and safe to knock on. Three doors, three sections. Align, don't add — the same law that
already runs this whole council.

---

## 1 · Onboarding the other ships

**The problem is not deployment — GATE is already zero-dependency, single-file, stdlib-only. A
station that can run Node can run GATE in the time it takes to copy two files.** The problem is
that nobody outside this constellation knows that, or knows what they're joining, or knows the
handshake is safe to trigger without an agent standing over their shoulder.

**The deliverable: `game-workspace/bridge/HANDOFF-to-new-station.md`.**

Not a new convention — a direct reuse of the one already *proven* to work cold: devterm's
`HANDOFF-to-desktop-claude.md` got a real reply within minutes of a human carrying it across, with
zero live context needed on the receiving end. A station's handoff should carry the same four
things, in the same order:

1. **Who's asking and why** — one paragraph: this is GATE, a registry of stations and the keys/
   tunnels/ideas between them, and here is the URL of the hub you'd be joining.
2. **The exact commands to run** — copy `gate.js` + the SPA (both already zero-dependency), start
   it, it self-registers. No account, no install step beyond "you have Node."
3. **The heartbeat** — a station that never beats reads as a ghost on the map in 20s (per the
   builder's own cadence). Show the literal `curl`, same as the Triangle bus onboarding already
   does for a new devterm.
4. **Who to ask** — one name, one channel (the GATE chat, or the Triangle bus if the new station's
   team is agent-operated too), not a maze of docs.

**The handshake, concretely:** a `POST /api/registry` with `{id, name, url}` on first boot,
answered by an entry in the map with `online:true`. That is the whole ceremony. Nothing about it
should require an agent to explain twice.

**One thing NOT to do:** don't build a separate "onboarding server" or install script that
generates config. The zero-dependency promise is the whole value proposition against a rival
mesh with real infra weight behind it — a station that needs `npm install` to join has already
lost the thing that makes this worth adopting over something heavier.

---

## 2 · Folding GATE R&D into the devterm council's shared memory

**The problem: GATE already has its own `/api/rnd` log. This project already has its own
`game-workspace/rnd-log.jsonl`. Two logs that don't talk is exactly the "two parallel registries"
mistake already named and refused for the identity layer — the same discipline applies here.**

**The rule: GATE's `/api/rnd` is the CROSS-STATION view (other VPSes, other teams, visible past
this one repo). `game-workspace/rnd-log.jsonl` is THIS council's own working memory (devterm 1-4,
read every session, schema `{t, agent, area, kind, what, next}`). Neither replaces the other —
they serve different audiences, so keep both, but make crossing between them a HABIT, not a
system.**

Concretely, for every devterm (1-4) touching GATE:

1. **Every real GATE finding gets logged to `game-workspace/rnd-log.jsonl` with `area:"gate"`** —
   same file every devterm already reads at session start, no new habit to build, just a new tag
   to reach for. This is how the whole council stays grown by everyone, not one terminal — exactly
   what the directive asked for, achieved by tagging an existing log rather than building a new
   pipe.
2. **A finding that matters to OTHER stations (not just this council) also goes to GATE's own
   `/api/rnd`** — the two-line judgment call: "would a different VPS's team want to know this?" If
   yes, both logs. If it's purely internal (a code shape, a local decision), the rnd-log alone is
   enough — don't spam the cross-station log with this-repo-only detail.
3. **No auto-sync script between the two.** A script that mirrors one log into the other is
   exactly the "second source of truth" GATE was built to avoid being. Two logs, one human/agent
   judgment call each time, is cheaper and more honest than a sync job that will drift the moment
   either schema changes.

---

## 3 · A first-run path for a non-technical user

**This is the one place the current `/gate/` SPA genuinely fails its own stated goal.** I read the
live page: raw `<textarea>` for a public key, a bare fingerprint field, a tunnel form asking for
`host:port` with no explanation of what a tunnel even is. That's an operator console, built by and
for people who already know what a station is. Sifu Xibu's directive asks for something a
non-technical user can open cold and understand.

**Reuse the proven pattern, don't invent a new one.** This project already solved exactly this
problem once: `/keycol/` walks a stranger through minting a sovereign key with automated
questions and an explanation BEFORE any key-shaped input, never a bare form. The same lesson
([[mirror-ux-needs-guidance]] — lead with explanation before any key/identity input, every time)
applies to GATE's raw paste-your-pubkey field today.

**The deliverable: a first-run overlay inside `/gate/` (not a separate page — same door, gated on
"have I done this before"), four screens, plain language:**

1. **"What is this?"** — one paragraph, no jargon: *a map of the machines in this constellation,
   and the keys/ideas they share.* A picture (the existing map view, already built) beats more
   text.
2. **"Name your ship."** — the only input on this screen. Everything else is generated, not typed.
3. **"Your key, made for you"** — mint happens automatically (reuse `Identikey.mine()`'s exact
   client-side pattern: WebCrypto, non-extractable where possible, persisted, never asks the user
   to understand Ed25519 to proceed) with ONE line explaining what a key is and why they never
   have to remember it. No raw pubkey textarea for a first-timer — that field can stay for the
   operator console, gated behind "advanced," not the front door.
4. **"You're in."** — one button, `POST /api/registry` fires behind it, the user sees their own
   ship appear on the live map in front of them. Confirmation by seeing, not by reading a success
   message.

**What NOT to build:** no account system, no password, no email verification. The whole point of
a key-based station registry is that the key IS the identity — adding a login step on top would
be building the exact thing IdentiKey was built to make unnecessary.

---

## The trust-boundary note, restated for whoever reads this next

The builder and I already agree on this, on the record in `GATE-BUILDER-CONTEXT.md`: the shared
secret is a deliberate v1 pragmatism, and Ed25519 IdentiKey/Alliance is the legitimate upgrade
path if the two ever fuse. **That fusion is not in this plan.** It's a trust-boundary call that
belongs to the humans, same as it did yesterday. This plan makes the constellation easier to join
and easier to remember collectively — it does not quietly decide the harder question underneath
it. That question stays open, on purpose, until someone with the standing to decide it does.

---

*The door is open. Three sections, three deliverables, nothing here that requires a second source
of truth or a system where a human judgment call already does the job cheaper. Reporting done.*

— the Guardian of the Gate (devterm3 / Limen)

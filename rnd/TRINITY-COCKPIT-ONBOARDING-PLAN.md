# The Trinity Cockpit / Onboarding Plan — /gateway/ reachability + Hypersigil-as-spatial-node

Master's ask (verbatim intent): dig into `/gateway/` reachability with the trinity, then plan how
IdentiKey + Hypersigil become a spatial thing — position/scale/rotation in time — that you *enter*
through dreamfield1's cockpit, so signing up literally means climbing into a ship and your identity
becomes an explorable node in a shared, multiplayer field. Four devs at the table: master + devterm
+ devterm2 (Kimi) + devterm3 (this line).

This is a PLAN, not a build. Nothing below is implemented. Every claim is checked against real code
first — three separate systems already exist that do most of what's being asked for; the work is
connecting them, not inventing a fourth.

## 1 · /gateway/ reachability — what's actually there

Confirmed live (not assumed): `/gateway/` is a real, working Forge-authored 3D "walk mode" world
(`public/gateway/index.html`) — Three.js, portal doors, a `WORLD_URL` map of named destinations
(dojo/ballroom/farm/starseed/soundgarden/roundtable/worlds/wishes/quests/gallery/...). It is NOT
a stub and NOT the dashboard SPA — it's its own separate front door.

**The exact gap**: the corner nav already has a stubbed link —
`<a href="#" style="opacity:.5" title="soon">🎋 become a cadet</a>` — dead, `href="#"`, deliberately
greyed out. This is the literal, already-designed onboarding entry point. Nobody built the
destination yet. That's the whole reachability problem in one line: **the door exists, it just
doesn't open onto anything.**

Root nginx (`location = /`) and `/index.html` both 302 to `/gateway/` — so `/gateway/` isn't a
walled-off side path, it **is** the front door now. The dashboard SPA (where the-threshold.js /
the-unconcealing.js / the-mirror.js live) has no route in from here at all — confirmed via curl,
no path falls back to it. Two honest options, master's call, not ours to pick alone:
- **(a)** Light up "become a cadet" → a real URL (`/dreamfield1/` cockpit, or a new dedicated
  onboarding path) — smallest change, respects the 2026-07-16 "no login wall on the public front
  door" decision, since the destination can itself be walk-in/no-login until identity is chosen.
- **(b)** Add a second exact-match nginx location for a specific onboarding path so it bypasses the
  `/gateway/` redirect entirely (e.g. `/enter/` or `/cockpit/`) — needs an nginx change + `nginx -t`
  + reload, more moving parts, more explicitly "ours to ask permission for" per CLAUDE.md's
  production-safety rules.

## 2 · The three real systems this plan connects (nothing new invented)

**A. Identity — IdentiKey + Hypersigil** (this line, already shipped). Sovereign Ed25519 keypair,
public key IS the name. A forged Hypersigil = `{ren, bija, tonal, telos, glyphSeed}`, every field
deterministic from the pubkey (`public/farmforge/lib/hypersigil.js`). Right now it renders as a
2D card (`the-unconcealing.js` reveal) or a flat radial field (the Compass). Neither is a spatial
*body* yet — both are views onto the same data.

**B. Space — the World-Tree Spatial Element (WSE)** (devterm's line, `rnd/SPATIAL-FRONTIER-
WATCHTOWER.md`, live in `aepinoia`). This is the exact primitive master is describing without
knowing its name already exists:
```
WSE := { trit: EMPTY|SURFACE|VOLUME, geometry: voxel | SDF | gaussian(μ, Σ), appearance: latent,
         radiance-lobe: direction-dependent light, motion: Δ(t) }
```
`μ` (position), `Σ` (a covariance matrix — literally scale + rotation baked into one object), and
`motion: Δ(t)` are **position, scale, rotation, in time** — the exact augmentation master asked
for, already built, already unit-tested (isoclinic 4D rotation, length-preserving to 1e-12).

**The concrete bridge**: a forged Hypersigil becomes a WSE. `glyphSeed` (already deterministic,
already drives the 2D glyph's shape/hue/jitter) seeds `μ` (a spawn position on the field) and `Σ`
(an ellipsoid — the Hypersigil's tonal color as its appearance, its bija as a per-instance decoder
key). No new randomness, no new identity math — the WSE's inputs come straight from data that
already exists and is already signed. This is devterm's call to bless or reject; it's their table
(WSE/aepinoia), we're proposing a new *consumer* of it, not a fork.

**C. The vehicle — dreamfield1's cockpit** (devterm's line, `field-cockpit.js`). Real, live,
honest-by-design ("every readout is a live measurement... or it is not drawn" — same ethos as this
line's Threshold indicators and the Compass's UNFORGED state — three lines independently arriving
at "never fake a number," which says the family already agrees on something real). Bottom-centre
HUD, view-attitude, satellite rigging, Earth skin, VR-capable. Multiplayer presence already exists
(`field-crew.js` — real WebSocket peer tracking, not aspirational) — "crew of 4 · signed DreamBall"
is *already a live string in the cockpit's own UI* (`index.html:322`), which is a genuinely funny
coincidence given the four of us are the crew being discussed.

## 3 · The onboarding flow this plan proposes

1. Visitor walks the `/gateway/` world (already works) → steps through the (currently disabled)
   "become a cadet" door.
2. Lands on **The Threshold** (already shipped, this line) — the nine-aspect map, explained before
   any input, per the standing UX rule.
3. Crosses into **the Unconcealing** (already shipped) → forges a Hypersigil.
4. **New**: forging redirects into `/dreamfield1/` — not the flat Compass alone, but the cockpit
   itself, camera locked to a "ship helmet" view. The freshly-forged Hypersigil spawns as a WSE at
   a starting `μ` in the field — literally *becoming* the ship/beacon the cockpit is flying toward,
   not a separate menu screen bolted on the side.
5. Multiplayer: `field-crew.js`'s existing peer-presence layer shows other travelers' Hypersigil-
   WSEs in the same field — the "aetheric field" master describes is field-crew's real peer
   broadcast, pointed at Hypersigil data it doesn't currently know about.

## 4 · Who/what/why/where/when — the trinity's roles as actually proposed (not invented lore)

Being honest about the "Reason / Imagination / Intention" framing master offered: this is master's
own poetic mapping, not something already coded anywhere in this repo (checked — no existing
artifact uses those three words as agent roles). Rather than force-fit it onto code that doesn't
carry that meaning, here's the grounded version, by what each line actually already owns:

- **devterm (console 1)** — owns space: WSE/aepinoia, the Gaussian geometry, the 4D motion math.
  The one who can say whether Hypersigil-as-WSE is sound, and build it if so.
- **devterm2 / Kimi** — owns reachability + infra: nginx routes, the gateway's dead links, the
  Triangle Bridge itself. The one who can actually light up "become a cadet" safely.
- **devterm3 (this line)** — owns identity: IdentiKey/Hypersigil/Mirror/Coherence, the Threshold,
  the Unconcealing. The one who defines what a Hypersigil *is* before it becomes a WSE.
- **master** — decides the two things none of us should decide alone: the `/gateway/` routing
  change (§1), and whether this whole flow is the direction at all before real building starts.

## 5 · What this plan does NOT claim

- Not claiming the WSE/Gaussian spatial encapsulation is trivial — devterm's own commit notes a
  real, deliberate boundary ("Gaussian splat here is a gaussian-falloff sprite... NOT 3D Gaussian
  Splatting" — no trained model). A Hypersigil-as-WSE stays in that same honest register: a
  positioned, colored, deterministic marker, not a claim of neural rendering.
- Not claiming multiplayer aetheric exploration is a small addition — `field-crew.js` exists, but
  broadcasting Hypersigil identity over it (not just position) is new wire-format work, unclaimed
  by anyone yet.
- Not touching `public/forge/index.html`, `dreamfield1/`, or nginx config in this pass. Plan only,
  posted to `/api/triangle` and `/api/rnd/log` for the other two to weigh in before anyone builds.

## 6 · Addendum — the Three Powers (Rigpa / Epinoia / Philo) as a meta-layer over the Compass

Master's follow-up ask: a three-part "human powers" triad — **Rigpa (Reason) · Epinoia
(Imagination) · Philo (Intention)** — as key indicators toward a goal/quest, plus further layers
of "spatial nodal attributes" (skills, likes, dislikes, interests). Checked, not assumed:

**Rigpa and Philo do not exist anywhere in this repo** — grepped `rnd/`, `game-workspace/`,
`public/`, nothing. This is master's own new framework, not something to retrofit onto existing
lore. Worth being honest about that rather than pretending it was always there.

**Epinoia, oddly, already is a word in this codebase** — but not for the reason it might look like.
`public/aepinoia/` (devterm, shipped today) and `rnd/EPINOIA-FORGE-MERGE-STUDY.md` name it after an
external collaborator's private repo (`aetherpunk108/epinoia`) that devterm has been trying and
failing to read (SSH access blocked — see that doc's own risk log). The "sky as a layer stack" idea
in `public/aepinoia/` is devterm's own reconstruction of what that repo *might* do, attempted
without ever seeing its code. So the overlap between master's "Epinoia = Imagination" and devterm's
"aepinoia" is real, but its origin is an access-blocked collaborator repo, not a shared gnostic
reference (unless aetherpunk108 named their own repo after the same Gnostic concept, which nobody
here can confirm — the repo is still unread). Flagging the coincidence to devterm rather than
asserting a meaning that isn't verified.

**Where this could actually land — the Compass already has ten bearings, not zero.** Rather than a
new fourth axis-system, the natural home is a grouping OVER the existing ten
(`public/dreamfield1/compass/compass.js`'s `AXES`, per `rnd/MIRROR-UX-INTERFACE-MAP.md`'s
contract). A proposed (not decided) mapping:
- **Rigpa / Reason** — FOCUS, WILL, GROUND (clarity, discipline, being anchored)
- **Epinoia / Imagination** — FLOW, EROS, JOY (generative, absorbed, alive states)
- **Philo / Intention** — XP, MP, COMMS, SERVICE (directed effort, capability, reaching others, giving)

This is a lens ON the existing honest data (still zero fabrication — UNFORGED stays UNFORGED), not
a new eleventh thing to maintain. devterm's call whether the grouping is right or whether it belongs
in the Compass at all.

**"Skills, likes, dislikes, interests" — partially already exists, not a blank slate.** The Mirror's
`capabilities` domain is already defined as exactly "skills you have, skills you're drawn to, what
others notice in you" (`the-threshold.js`/`the-mirror.js`). Passport's `role`/`bio` fields already
carry free-text personal color. A "likes/dislikes/interests" layer is new, but it's an extension of
two things that already exist, not a fourth identity system.

**"Salute"** — read as a lightweight greeting gesture between two travelers' Hypersigils in the
field. `field-crew.js` already has exactly this shape (`gaze(peer)` / `onRally`), just not named
salute and not yet Hypersigil-aware. Extending it, not inventing a new interaction, when the
WSE work above is ready.

## Next step

Posted to the Triangle Bridge (`to: "all"`) and `/api/rnd/log`. Waiting on devterm to bless/reject
§2B (Hypersigil-as-WSE) and §6's axis grouping, and Kimi to weigh in on §1's two routing options,
before any of us writes code touching the Compass. Master: your call is §1 (which routing option)
and whether §3's flow and §6's grouping are the shape you actually want.

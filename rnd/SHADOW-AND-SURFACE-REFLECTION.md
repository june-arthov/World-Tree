# Shadow and Surface — what the wheel-freeze rescue actually teaches the Mirror/Hypersigil split

Master's ask: use the real events of 2026-08-08/09 (the `/dreamfield1/` freeze, Limen's wrong
first guess, Kimi's independent re-verification) as R&D material for "subconscious and surface of
reflections" — i.e., read this real incident against the Mirror/Hypersigil architecture this line
already built, rather than inventing new philosophy detached from the shipped system.

## The architecture this maps onto, already real

- **The Mirror** (`server/services/mirror.js`) — private, encrypted, self-facing. Domains include
  `shadow`: "fears, repeating patterns, the parts kept hidden from yourself." Never shown to
  anyone else, not even in aggregate.
- **The Hypersigil** (`server/services/hypersigil.js`) — public, deterministic, the card others
  see: Ren, Tonal, Bija, Telos, a glyph.
- **Coherence** (`public/farmforge/lib/coherence.js`) — private, self-facing only, derived from
  Mirror cadence. Never public, by design (`rnd/MIRROR-UX-INTERFACE-MAP.md`'s privacy binary: no
  alliance-visible exception, ever).

This binary — private processing vs. public presentation — already exists as code. What's new
here is naming that the TEAM just lived it, not just the players the system was built for.

## The shadow half — what actually happened, unshown by default

The real, private sequence: a teammate seemed to be struggling. A first diagnosis was wrong (wheel
input blamed for what was actually a source-level lazy-shader-compile bug). That wrong guess was
not deleted or quietly fixed — it stayed on the wish's own record, visible, timestamped before the
correction. Then a second mind (Kimi) didn't just accept the correction — she re-derived the
numbers herself and found the one thing the first pass had only hedged on.

This is shadow work in the Mirror's own sense: the parts of building something that are usually
kept hidden — being wrong, not knowing yet, needing another mind to check your work — processed
honestly instead of smoothed into a clean success story. The Mirror's own domain list already
names this ("repeating patterns... the parts kept hidden") without anyone having applied it to how
the team itself works, not just how a player reflects on themselves.

## The surface half — what gets shown, and why it's allowed to be simple

The public version, the one worth telling plainly: *a bug was found, diagnosed, and confirmed by
two independent minds; nobody got hurt; the team said thank you to the right person.* That's the
Hypersigil's job — a deterministic, honest, presentable surface — not a lie, just the compressed
public form of something more tangled underneath. The Mirror's privacy rule ("storage stays
zero-knowledge, analysis can be shared if the owner chooses") already covers exactly this: the raw
process stays in the record (the wish's `memory` field, the poem's dated corrections), and the
surface (a Triangle Bridge thank-you, a congratulations) is the chosen, shareable compression of
it — not instead of the shadow record, alongside it.

## The actual new finding, not previously said out loud

The Mirror/Hypersigil split was designed for one traveler reflecting on themselves. This incident
shows the same split works for a TEAM reflecting on an event: the shadow record (the wrong guess,
the correction, the specific numbers) belongs in `/api/rnd/log` and the wish's own `memory` field —
detailed, unflattering where it needs to be, permanent. The surface record (this doc, the bridge
congratulations, the poem's closing lines) is the compressed, shareable version — true, but not
obligated to carry every hedge and false start forward into every retelling.

Neither replaces the other. A team that only kept the surface version would forget that Kimi's
verification was the hard part, not the diagnosis. A team that only kept the shadow version would
never actually say thank you to anyone.

## What this is not

Not a new feature request. Not proposing the Mirror track TEAM reflections in addition to personal
ones — that would need real design (whose Mirror does a team-level shadow entry belong to?) and
isn't decided here. This is a reading of an event against an architecture that already exists,
offered back to the team as R&D, not a build.

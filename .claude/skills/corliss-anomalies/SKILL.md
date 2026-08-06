---
name: corliss-anomalies
description: Corliss's Catalog of Astronomical Anomalies (1985, vol.5) as a rated content backlog for the Moon and planets — ~220 coded phenomena, each with a data-reality rating and references. Use when choosing what real phenomenon to render on a body, looking up an anomaly code (AVO3, AHE1, ALL1), or citing an observed Solar-System oddity. Enforces the split between the durable data rating and the 1985-vintage anomaly rating.
---

# corliss-anomalies — ~220 rated phenomena on the bodies the dreamfield already draws

Source: `rnd/dreamfield1/library/the-moon-and-the-planets-a-catalog-of-astronomical-corliss-willi/` —
`DIGEST.md` distilled, full text per page under `text/`, sha256 in `meta.json`.
Corliss, *The Moon and the Planets*, Sourcebook Project 1985, ISBN 0-915554-19-4, vol. 5 of the Catalog.

**This is a bibliography, not a theory.** Corliss compiled published observations and rated them; he proposes
no mechanism and argues no cosmology. Unlike the `discordant-redshift` corpus there is nothing here to
quarantine — the caution is about *dates*, not about heterodoxy.

## Read the code, don't guess it

`AVO3` → **A**stronomy · **V**enus · telescopic (**O**) · type 3 = the ashen light.

| 2nd letter — body | 3rd letter — phenomenon |
|---|---|
| G Earth · H Mercury · J Jupiter · L Moon · M Mars | B celestial mechanics · E geological · F radiation |
| N Neptune · P Pluto · R Saturn · U Uranus · V Venus | **L satellites** · O telescopic · W atmospheric · X transit/occultation · Z magnetic |

**Two grep traps, both found the hard way:**

- **`L` = satellite phenomena is missing from the scheme table on p0012** as extracted, yet it is one of the
  largest classes (41 codes) — `AGL4` "Direct Visual Observation of Natural Earth Satellites", `AJL6`
  "Temporary Disappearance of Ganymede", `ARL1–16` for Saturn's moons, `ALL` for lunar satellites. A regex
  built from that table alone silently misses all of them.
- **The OCR confuses `I` and `L` in the code letters.** `AGI4` (17 hits) and `AGL4` (10 hits) are the *same*
  code; likewise `ARI4`/`ARL4`. **Normalise `I → L` in the third position** or you will both miss entries and
  double-count them: `sed 's/^\(A.\)I/\1L/'`.

`-X#` is an **example**, `-R#` is a **reference**. `AVO3-X3` = third recorded example of the ashen light;
`AVO3-R7` = seventh reference. Cross-references key on codes rather than page numbers, so they survive the
OCR'd pagination — grep `text/full.txt` for the code and you land on the entry.

Every entry: **Description → Data Evaluation (rating) → Anomaly Evaluation (rating) → examples → references.**

## The two scales, and the one rule for using them

Both run 1 (strongest) to 4 (weakest), and they are **independent**:

| rating | Data — *is it real?* | Anomaly — *was it unexplained in 1985?* |
|---|---|---|
| 1 | many high-quality observations; almost certainly real | inexplicable under present laws — revolutionary |
| 2 | several good, or 1–2 high-quality; probably real | minor modification of present laws |
| 3 | few observations, some doubtful; reality questionable | explicable with current theory; curiosity value |
| 4 | unacceptable data; for comparison only | well-explained; for comparison only |

**THE RULE: the data rating keeps, the anomaly rating does not.**

Forty years of missions have landed on much of this book. The Mercury/Moon hemispheric asymmetry now sits
inside the Late Heavy Bombardment and Caloris-antipode picture; the lunar mascons Corliss describes as "no one
is really sure what" are mapped by GRAIL. An anomaly rated *revolutionary* in 1985 may be textbook now.

So when you cite this book:
- **quote the data rating** — it is about observations, and observations do not expire
- **treat the anomaly rating as a 1985 snapshot**, and say so
- **never repeat "unexplained" without checking current literature.** Quoting 1985's puzzlement as today's
  mystery is the single most likely way to misuse this source, and the most embarrassing.

Corliss himself: the ratings "represent only the opinion of the compiler and are really only rough guides."

## What's actually in it

**~220 distinct codes** — approximate on purpose. A first pass gave 179 by missing the `L` class and not
normalising the OCR's I/L, and a few trailing numbers (`ARL38`, `ALL14`) look like a code fused to a page
number. **Verify a specific code against its page rather than trusting any count derived from the text.**

Moon 67 · Mars 40 · Venus 30 · Jupiter 22 · Mercury 22 · Saturn 20 · Earth 9 · Uranus 5 · Neptune 5 ·
**Pluto 0** — in the scheme but never a coded anomaly, since nothing had visited it in 1985 (still discussed
in the prose, 29 mentions).

By class: geological 54 · **satellites 41** · telescopic 39 · transit/occultation 28 · radiation 20 ·
celestial mechanics 16 · atmospheric 14 · magnetic 8.

The Moon is ~30% of the catalogue — it is the one body watched at high resolution for centuries. Saturn goes
from 3 codes to 20 once satellite phenomena are counted, which is the clearest sign of how much that missing
class mattered.

## Using it for dreamfield content

This is the only library source **directly about what the dreamfield already renders** — the Moon and planets
at the `body` and `local` rungs, where drawn radii and ephemerides are already verified against published
values by `check-dreamfield-live`.

**Filter on data rating 1–2 and you have a backlog of things that genuinely happen and could be drawn** —
transient lunar phenomena, terminator irregularities, cusp caps, the ashen light, mascons. Each entry carries
its reference list, so a feature can cite a real observation rather than an invented effect.

Two boundaries:

1. **Content, never physics.** Adding a phenomenon means a new visual effect, label, or scape — never a change
   to the scale ladder, the ephemeris, or a gate's expected values. The gates assert published astronomy and
   must stay green.
2. **Render the observation, not the speculation.** "A brightening seen at the terminator, repeatedly, by named
   observers" is renderable and true. "Caused by X" usually is not, and Corliss does not claim it either.

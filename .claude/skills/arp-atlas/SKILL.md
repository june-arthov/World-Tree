---
name: arp-atlas
description: Halton Arp's Atlas of Peculiar Galaxies (1966) as working reference — the 338 objects, the six-category visual gradient, and how to turn them into dreamfield scapes. Use when building or naming galaxy content, choosing a peculiar-galaxy morphology, or citing Arp numbers. Observational reference only; for Arp's redshift claims use the discordant-redshift skill instead.
---

# arp-atlas — 338 real peculiar galaxies as content

Source: `rnd/dreamfield1/library/haltonarpthe-atlas-of-peculiar-galaxies/` — full text under `text/`,
distilled in `DIGEST.md`, provenance and sha256 in `meta.json`.

**This is uncontested reference data.** Arp numbers are in everyday professional use. Nothing here depends on
Arp's later cosmology, and you may cite it plainly.

## The taxonomy, and its traps

| Arp numbers | category |
|---|---|
| 1 – 102 | peculiar spiral galaxies — largest class |
| 102 – 145 | spirals with companions attached to spiral arms |
| 91 – 114 | ambiguous — can't tell if the E is attached to the spiral or the reverse |
| 146 – 268 | neither primarily E nor spiral, or peculiarity outside the first two categories |
| 269 – 327 | group character dominant |
| 332 – 338 | miscellaneous (six objects) |

**Two traps, both from Arp's own preface (p0006):**

1. **The ranges overlap on purpose.** 102 is in two categories; 91–114 straddles a boundary. Code that bins
   these as disjoint will misfile objects. Model it as a gradient with overlaps, or as tags, not as an enum.
2. **The categories do not cover every object.** Arp's prose accounts for 1–102, 102–145, 146–268, 269–327
   and 332–338 — which leaves **328–331 uncategorised**. Those objects *do* exist: the Atlas has plates for
   Arp 328, 329, 330 and 331, and the contents index runs in unbroken blocks of four from 1–4 through
   337–338. So the **numbering is dense 1–338** and safe to enumerate; it is the *category mapping* that has
   a hole. Code that derives a category from an Arp number must handle 328–331 returning nothing rather than
   defaulting them into "miscellaneous", which is a different range (332–338).
   (Verified against the plate list, not inferred from the preface — the preface alone reads as though those
   four objects are absent, and they are not.)

Arp grouped "all the objects that look alike" and emphasised *"the gradual change of the peculiarity from
object to object"*. That ordering is the useful property: adjacent numbers look alike, so the catalogue is
already sorted for a visual browser or a morph slider.

## Using it for dreamfield content

- **Coordinates are not in this book.** The extracted text has no RA/Dec. They come from resolving the
  NGC/IC/UGC identifier through a catalogue. That lookup is a work item, not something this source supplies —
  do not invent coordinates, and do not let a generator emit an Arp object without a resolved position.
- **Good picks are the ones Arp emphasised**: the most conspicuous peculiarities, since he selected for exactly
  that. Bridges, tails, filaments, attached companions.
- **Arp 227 (NGC 470/474)** also appears in the discordant-redshift corpus — the two books share subjects, so
  it is a natural bridge object if V01 ever links content to lore.

## Citing Arp honestly on mechanism

Arp argued from the plates that the shapes could not come from stellar orbits in a central force field, and
proposed **magnetic fields interconnecting ionised gas**, doubting that gravity and dynamical friction could
produce filaments with "a degree of viscosity approaching that of an elastic medium" (p0004).

Modern astronomy explains most Atlas objects as **tidal interaction and merging** — a quantitative theory Arp
did not have in 1966. So: his *observation* that simple central-force orbits fail was correct; the mechanism
found was gravity between galaxies, not magnetism. Say it that way. Crediting him for the observation costs
nothing and is accurate; crediting the magnetic mechanism is not.

## Where this must not go

Do not let this skill's content reach the physics gates. `check-dreamfield-live` asserts drawn planetary radii
and Kepler residuals against published values; galaxy morphology is decoration above that layer and must not
alter it. Adding an Arp object is content work — new scape, new label, new mesh — never a change to the scale
ladder or the ephemeris.

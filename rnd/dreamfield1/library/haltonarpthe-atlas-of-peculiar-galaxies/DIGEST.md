# Arp — *Atlas of Peculiar Galaxies* (1966)

Halton Arp, Caltech / Palomar 200-inch. 190 pp, 7,897 words of text — the book is overwhelmingly **plates**,
so the word count is low by design, not by extraction failure. Page citations below are to `text/pNNNN.txt`.

**Standing of this source: uncontested.** This is a standard observational catalogue. "Arp 273", "Arp 220"
are in everyday professional use, and nothing in this Atlas depends on Arp's later redshift arguments. Treat
it as reference data.

## What it is

338 numbered peculiar galaxies and groups, photographed with the Palomar 200-inch, selected for the
*conspicuousness* of their peculiarity. Candidates drawn initially from Zwicky and Vorontsov-Velyaminov
(p0003). Arp's stated motive was narrower than the result: he set out in 1962 to assemble photographs
disproving that spiral arms are explicable as stellar orbits in a central gravitational field, and the
peculiar objects turned out to be interesting enough that the spiral-arm investigation was postponed (p0003).

## The taxonomy — grouped by appearance, deliberately not rigorous

Arp is explicit that "no rigorous attempt at classification has been made… grouped empirically, putting
together all the objects that look alike", with emphasis on *the gradual change of the peculiarity from
object to object*, and cross-referencing where an object belongs in more than one place (p0006).

| Arp numbers | category |
|---|---|
| **1 – 102** | peculiar spiral galaxies — the largest class |
| **102 – 145** | spirals with companions attached to spiral arms (largest subclass; ranges overlap by design) |
| **91 – 114** | the ambiguous zone — impossible to say whether the E is attached to the spiral or the spiral to the E |
| **146 – 268** | not primarily classifiable as either E or spiral, *or* whose outstanding peculiarity falls outside the first two categories |
| **269 – 327** | **group** character is the dominant consideration |
| **332 – 338** | miscellaneous — six objects classifiable only as such |

Note the deliberate overlaps: 102 appears in two ranges and 91–114 straddles a boundary. Any code that
treats these as disjoint bins will misfile objects. The sequence is a *gradient*, not a partition.

## Arp's physical reading of the plates (p0004)

Worth separating from the taxonomy, because this is interpretation:

- The forms "imply a much more important role for the gas in general, and point to the existence of either
  new forces or forces which previously have been little considered."
- Against a purely gravitational, frictionless-fluid treatment: "the twisted, distorted shapes and curious
  linkages… suggest that viscosity-like forces are present. Dynamical friction does not seem sufficient
  because some of the filaments suggest a degree of viscosity approaching that of an elastic medium."
- His candidate: "magnetic fields that interconnect regions of wholly or partially ionized gas", crediting
  Vorontsov-Velyaminov for stressing the magnetic nature of these effects.

Modern astronomy explains most Atlas objects as **tidal interaction and merger** — which was not available
to Arp in 1966 as a quantitative theory. His observation that the shapes are not explicable by simple
central-force orbits was right; the mechanism found was gravity acting between two galaxies, not magnetism.
State it that way when citing him.

## Why this matters to the dreamfield

The Atlas is a ready-made list of **338 real objects with real morphologies** and a taxonomy that is already
ordered as a visual gradient — which is exactly the shape a procedural generator or a scape-selection UI
wants. Coordinates are *not* in the extracted text; they come from the object identifiers (NGC/IC/UGC) via a
catalogue lookup, and that lookup is the work item, not a thing this book supplies.

One line worth keeping in mind for a project that renders galaxies: *"when looked at closely enough, every
galaxy is peculiar"* (p0003).

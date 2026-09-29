# Chapter 1: The Ink Laws
*(Tufte school — data-ink, chartjunk, density, integrity. Commons notes; fold in The Visual Display of Quantitative Information for the canonical cases.)*

## Core Idea
Ink (pixels) spent on anything other than data is a tax on the reader's attention. The discipline: maximize the share of ink that IS data, within reason — then use the reclaimed quiet to show MORE data, not more decoration.

## Frameworks
- **Data-ink ratio** = data-ink / total ink. Raise it by two erase passes: (1) erase non-data-ink (frames, fills, grids that answer no question); (2) erase redundant data-ink (the bar, its label, its color, and its icon all saying "82%" — keep the strongest one or two).
- **Chartjunk** — decoration masquerading as information: moiré/hatching vibrations, 3D extrusion on flat numbers, ornamental borders, skeuomorphic dials where a digit would do. The test is deletion: nothing lost → junk.
- **Data density** — amount of data per unit area. Tufte-school displays run 10-100× denser than default dashboards. Instruments for raising it: shrink marks, tighten leading, inline graphics, small multiples, layering. Clutter is a design failure, not an information property.
- **Sparklines** — word-sized, axis-free graphics set inline with text or labels: `CPU ▁▂▄▂▇ 62%`. They give every number a memory. Perfect for outliner rows, HUD chips, telemetry readouts.
- **The lie factor** — (size of effect in graphic) / (size of effect in data). Keep ≈ 1. Truncated axes that turn +3% into a cliff, areas that square a linear change, icons that scale in two dimensions for one-dimensional data — all lies.
- **Comparisons, causes, time** — a reading becomes information only against a reference: previous value, twin value, budget, threshold, trend. Build the reference INTO the display.

## Applied to our surfaces
- **Field Lens rows**: `🛰 Rigging  171 stars ▁▃▃▅ 👁` — icon = identity, count = reading, sparkline = short history, eye = control. No borders between rows; a faint value-shift separates ground from data.
- **HUD chips**: one signal color for the *live* part only; static words in muted ink.
- **Forge outliner**: type icon + name + tiny state glyphs; counts right-aligned in data face; NO per-row backgrounds (zebra striping is usually chartjunk at our densities — spacing does the work).

## Key Takeaways
1. Two erase passes on everything, always.
2. Reclaimed ink buys density, not decoration.
3. Every number gets a reference (delta, spark, threshold) or a demotion.
4. Lie factor ≈ 1 — honest scales even when drama tempts.

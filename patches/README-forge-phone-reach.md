# patches/forge-phone-reach.patch — the forge's bars, reachable on a phone

**Status: PRODUCED, NOT APPLIED.** `FORGE-RULES.md` rule 4 — *AI agents produce patches, humans
promote.* `git apply --check` is clean.

```bash
git apply patches/forge-phone-reach.patch
```

## Name it accurately when promoting

Per review, do **not** promote this as "phone reach fixed". Promote it as:

> **removes the silent rescale and makes both bars reachable — leaves 28 panel-chrome targets and a
> separate short-viewport fold problem**

The next reviewer will grade it against its name.

## What it fixes — measured with it applied, then reverted

| | before | after |
|---|---|---|
| **page rescale** | layout 390 vs visual **532** (~73% zoom) | **390 / 390 — gone** |
| targets under 44px (`uxcheck`) | **50** | **28** |
| `#toolbar` | fixed row wider than the screen | scrolls · last item reachable · 17 buttons, **0 under 44** |
| `#drxr-menubar` | children ran to x=677 | scrolls · last item reachable · **0 under 44** |
| page errors | 0 | 0 |

Desktop untouched — the media query stops at 820px.

## What it does NOT fix

- **28 targets remain under 44px**, all panel chrome (16×16 `–` minimise buttons on `info`, `outliner`,
  `viewcam-badge`, `mproster`; `out-search` at 349×23).
- **The short-viewport fold problem is NOT addressed** — filed separately. See below.

## The correction I owe to review

I originally wrote that removing the rescale "uncovered a panel-placement bug the zoom had been hiding".
**That was wrong**, and an independent review proposed the test that settles it: render the patched
layout at the same width but a *tall* viewport.

```
390×1151   viewcam-badge top=995 · mproster top=960   → both FIT
390×844    viewcam-badge top=903 · mproster top=868   → both BELOW THE FOLD
```

The panels are **not mispositioned**. The 73% zoom was buying vertical room by shrinking the whole page —
a bad trade, but a real one. So removing the zoom costs two controls on a short viewport, and that is a
genuine trade this patch makes, not a bug it reveals.

**I tried to fix that here and took it back out.** On a phone those panels compute `position: relative`,
not fixed — a mobile stylesheet deliberately puts them in normal flow, overriding even
`#viewcam-badge`'s own inline `position:fixed`. So `bottom: 92px` offset them from their *flow*
position, landing the roster on top of the toolbar. Two attempts, both wrong, because I was layering CSS
onto a positioning model I had assumed rather than read. It belongs to whoever owns that mobile layout.

## On the "50 → 28" figure

`uxcheck` measures the **effective hit area**, not the raw box: it probes `elementFromPoint` at
±(44/2−2)px and treats a target as 44 if the hits land on the same element, so `::after`-expanded
targets are not counted as failures. That is *not* WCAG 2.5.5's spacing-inclusive definition — under
that reading the count would differ. Both runs were a cold load with the same start-button click and no
panels manually opened.

## How it was measured

Probing at 390px with **mobile emulation off**, so the browser could not hide the overflow by zooming.
After a rescale, `scrollWidth === innerWidth` and a "no horizontal overflow" check reads **clean** while
the page sits at 73%. The reliable detector is `documentElement.clientWidth` vs `window.innerWidth`.

# patches/forge-phone-reach.patch — the forge, usable on a phone

**Status: PRODUCED, NOT APPLIED.** `FORGE-RULES.md` rule 4 — *AI agents produce patches, humans
promote.* `git apply --check` is clean against the current tree.

```bash
git apply patches/forge-phone-reach.patch
```

## Measured, with it applied at 390×844

| | before | after |
|---|---|---|
| **page rescale** | layout 390 vs visual **532** (~73% zoom) | **layout 390 / visual 390 — gone** |
| targets under 44px (`uxcheck`) | **50** | **28** |
| `#toolbar` | fixed row wider than the screen | scrolls · last item reachable · 17 buttons, **0 under 44** |
| `#drxr-menubar` | children ran to x=677 | scrolls · last item reachable · 3 buttons, **0 under 44** |
| page errors | 0 | 0 |

Desktop is untouched — the media query stops at 820px.

## The cause

Two fixed bars, both using `position:fixed; left:50%; transform:translateX(-50%)`, both wider than the
screen. `#toolbar` ended at **x=532 — exactly the visual viewport width**, i.e. it was the thing
deciding how far the browser had to zoom out.

**This is the third instance of the identical bug in this codebase.** `/roundtable/`'s `#tools` had the
same shape and hid 12 of its 16 room tools off both edges (fixed in `0f90ac7`). It is worth treating
"centred fixed bar" as a known hazard here.

## What it does NOT fix — and one thing it uncovered

- **28 targets are still under 44px**, all in panel chrome rather than the bars: the 16×16 `–` minimise
  buttons on `info`, `outliner`, `viewcam-badge`, `mproster`, plus `out-search` at 349×23. That is a
  broader piece of work across the forge's panel furniture, not this patch.
- **It reveals 3 controls sitting below the bottom edge** (`#viewcam-badge` and `#mproster`'s minimise
  button, at y=874–909 in an 844px viewport). These are **not a regression**: at 73% zoom the viewport
  was effectively ~1151 CSS px tall, so they fitted. *The rescale was hiding a second bug by shrinking
  everything to fit.* Removing the zoom is what made them visible as a problem.

## How it was measured

Probing at 390px with **mobile emulation off**, so the browser could not hide the overflow by zooming.
That is the only way this class shows up: *after* a rescale, `scrollWidth === innerWidth` and a
"no horizontal overflow" check reads **clean** while the whole page sits at 73%. The reliable detector
is `document.documentElement.clientWidth` vs `window.innerWidth`.

Applied temporarily to measure, then `git checkout -- public/forge/index.html` to restore.

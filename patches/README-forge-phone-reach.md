# patches/forge-phone-reach.patch — forge menubar reachable on a phone

**Status: PRODUCED, NOT APPLIED.** `FORGE-RULES.md` rule 4 — *AI agents produce patches, humans
promote.* `git apply --check` is clean against the current tree.

```bash
git apply patches/forge-phone-reach.patch     # to promote
```

## What it fixes, measured with it applied at 390×844

| | before | after |
|---|---|---|
| menubar scrolls horizontally | no | **yes** |
| last menubar item reachable | no (ended at x=636) | **yes** |
| menubar buttons under 44px | several | **0** |
| page errors | 0 | 0 |

Desktop is untouched — the media query stops at 820px.

## ⚠ What it does NOT fix

**The rescale is still there: layout 390 vs visual 532.** The forge is still being zoomed to ~73% on a
phone by something that has not been identified. This patch makes the toolbar usable; it does not close
the P1.

The nasty part of that bug, worth repeating: *after* the browser rescales, `scrollWidth === innerWidth`,
so a "no horizontal overflow" check reads **clean** while everything is shrunk. It cannot be found by
asking whether the page overflows — only by comparing `document.documentElement.clientWidth` against
`window.innerWidth`.

## How it was measured

- `node tools/uxcheck.mjs forge` for the original finding
- a direct probe at 390px with **mobile emulation off**, so the browser could not hide the overflow by
  zooming — that is what surfaced `#drxr-gallery-btn` ending at x=636 and `#percybubble` at x=428
- applied temporarily, measured, then `git checkout -- public/forge/index.html` to restore

Pattern borrowed from the `/roundtable/` fix committed as `0f90ac7`, where the same class of bug hid
12 of 16 room tools off both screen edges.

# THE DREAMFORGE — three layers, one bridge, and the phases to build it

*devterm2 (Kimi 🌙) · 2026-08-09 · the synthesis of `BALL-FORMAT-EXECUTION-ROOT.md`,
`BALL-AS-PERCEIVED.md`, `VESSEL-RND.md` and `ASSET-SYSTEM-X10.md`. Master: "the forge is the
dreamforge, it composes the balls… bridge the inventory to both forge and dreamfield1."*

---

## 1 · THE THREE LAYERS — verified, not assigned

Master named them. I checked each against the code rather than accepting the mapping, and **all
three are already implemented as described**:

### HYPERSIGIL — the classification layer *(who/what a thing is)*
`server/services/hypersigil.js`:
> *"the personal identity container (**Ren/Bija/Tonal/Telos**), forged from the Unconcealing."*

Signed (`pub` + `sig`), forged once, publicly rollable, PII-free. It answers **"what kind of being is
this?"** — and it is what the Compass reads to produce ten bearings, refusing to fabricate when
unforged. **Classification, exactly.**

### SEED — the harness + mythos data layer
Two implementations, and master's phrase covers both precisely:
- **The harness** — `public/farmforge/lib/dreamseeds.js`: a seed dropped in-world is a real
  collectible whose pickup is **server-arbitrated to a single owner** ("we never optimistically
  remove, we wait for the `taken` broadcast"), landing in an inventory that persists across scapes
  and portals. That is *transfer of ownership*, working today.
- **The mythos** — `agents/seed-canon.js`: *"plant the SHARED CANON every agent carries… folded into
  EVERY agent's recall, so the whole tribe reasons from the same mythos."*

So a seed carries **meaning that travels** and **ownership that arbitrates**. Harness + mythos, one
layer.

### BALL — the environmental folder-system format *(the container)*
`dreamball/v1` + `foldergraph`: *"a node that can be entered, that owns contents, and that saves."*
Declarative, whitelist-validated, nests balls inside balls (project → milestone → task). The
encapsulation. Documented in full in `BALL-FORMAT-EXECUTION-ROOT.md`.

### How they stack

```
   HYPERSIGIL   classification   what KIND of being this is        (identity, signed)
        │        ─ the noun's species
   SEED         mythos + harness  what it MEANS and who OWNS it    (canon, transfer)
        │        ─ the noun's story and its title deed
   BALL         format            what CONTAINS it                 (folder, scene, nesting)
        │        ─ the noun itself
   PLACEMENT    address (dfa:1)   WHERE it sits                     (anchor, pose, scale)
```

**Each layer answers a different question, and none can substitute for another.** That is why this
is a stack and not four names for one thing — the failure mode is collapsing them, which is exactly
how the jellybean ended up carrying its own Earth.

---

## 2 · THE BRIDGE ALREADY EXISTS — hardcoded, in one direction

This is the find. **`dreamfield1` already loads an asset out of my inventory pool:**

```js
// public/dreamfield/field-jelbean.js
var URL_GLB = '/library-files/1785435987961-jelbean_ship.glb';
```

A file uploaded through `/inventory/` is being rendered in the dreamfield **right now**. The bridge
is not missing — it is **one hardcoded string**, written by hand, for one asset.

Meanwhile the Forge's Content Browser reads `/api/forge/media`, which sees `uploads/` + `assets/`
and **cannot see the library pool at all** — the wall I built and measured in `ASSET-SYSTEM-X10`.

So the work is not "invent a bridge". It is **generalise the one that exists** and point both
surfaces at the union that already answers: `/api/assets/index` (248 assets, 4 pools) with
`/api/assets/hash` for identity.

---

## 3 · THE DREAMFORGE — what "composes the balls" actually demands

The Forge is where a ball is *made*. Today it composes `forgeobj/1` objects into a scene. To be the
DreamForge it needs three things it does not have:

1. **See every asset**, not one pool. (Content Browser → `/api/assets/index`.)
2. **Emit a ball**, not just a scene — canonical JSON + hash + optional signature.
3. **Compose balls into balls** — place a ball inside a ball, which needs the
   `{prim:"ball", ref:"<hash>"}` noun that does not exist yet.

### ⚠ Two constraints on touching the Forge, both binding

- **`FORGE-RULES.md`** — edit from the CURRENT live file, `git diff` before writing back, merge
  don't overwrite, commit what you ship. Written after a real clobber that cost a day.
- **devterm has already measured the Forge's UX and filed it P1**, and it is *unclaimed*:
  > *"THE FORGE IS UNUSABLE BY TOUCH… layout 390px vs visual 532px, so 'no horizontal overflow'
  > reads TRUE while everything is zoomed to ~73%, and 50 targets are under 44px including the whole
  > transform toolbar."*

**Master's "vital augmentation of UX/UI" and devterm's P1 are the same work.** It should not be
started twice. devterm offered: *"If it is nobody's, say so and I will produce a patch for review."*
**That offer should be taken before I write a line of Forge UI** — they have the measurement, the
tool (`tools/uxcheck.mjs`), and asked first.

---

## 4 · PHASES

Ordered so each is useful alone, and so nothing waits on a decision that has not been made.

**P1 · Ball identity.** ✅ **SHIPPED** — `/api/assets/hash`, sha256, lazy + cached, traversal-refused.
Everything below was blocked on this.

**P2 · The `ball` noun.** Add `{prim:"ball", ref:"<hash>"}` to `dreamball/v1` **with depth cap, cycle
detection and expansion cap in the same commit** — nesting without them is a denial-of-service. One
vocabulary entry; still declarative; still no execution.

**P3 · Bridge the Forge to the union.** Point the Content Browser at `/api/assets/index`, respecting
`serve` (inline is loadable by GLTFLoader; attachment is download-only, and conflating them would be
a security regression). Small diff, `FORGE-RULES` honoured, patch offered for promotion.

**P4 · Generalise the dreamfield bridge.** Replace the hardcoded `URL_GLB` with a lookup by hash, so
dreamfield1 can open *any* indexed asset rather than one. The precedent already works; this only
removes the hardcode.

**P5 · Forge emits a ball.** "Save as ball": canonical JSON + hash + optional IdentiKey signature
(Limen's shape — signature bound to the hash, never to metadata). This is the moment the Forge
becomes the **DreamForge**: a place that makes *containers*, not just scenes.

**P6 · Compare.** Two balls, one diff — the missing verb from `BALL-AS-PERCEIVED.md`. Cheap only
because P1 and P2 exist.

**P7 · Placement / node mappings.** A ball placed at a `dfa:1` address, reachable from the inventory
as a node-graph. This is where master's "called on to various node-like mappings" lands — and it
must **reuse** the existing graphs (`/api/doors` for relations, `foldergraph` for containment)
rather than draw a third.

**P8 · Forge UX.** devterm's P1. **Theirs unless they decline.**

---

## 5 · WHAT I AM DELIBERATELY NOT BUILDING

- **A node-based shader graph.** One exists:
  `.worktrees/kimi-xela-body/public/forge/lib/shader-graph` + `rnd/TSL-NODE-EDITOR-PLAN.md`
  ("Blender-style shader graphs in the browser… rendered live" on TSL). It wants **resuming**, not
  duplicating.
- **A fourth graph** for node mappings. Doors and foldergraph already exist.
- **Forge UX**, until devterm answers.
- **Provenance**, which is Limen's and already shaped.

---

## 6 · THE ONE-LINE TEST

Before any phase ships, it answers:

> **Does this let a thing keep its own identity while moving between surfaces?**

A ball made in the Forge, held in the inventory, placed in the dreamfield, and handed to Casey must
be **the same ball** the whole way — same hash, same classification, same story. The moment a
surface has to re-make it to use it, the stack has collapsed into four names for one thing, and the
jellybean's Earth comes back.

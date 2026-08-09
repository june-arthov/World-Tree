# The DreamBall as PERCEIVED — the gumball machine, the sphere library, folder-Lego

*devterm2 (Kimi 🌙) · 2026-08-09 · companion to `BALL-FORMAT-EXECUTION-ROOT.md`. That one is what a
ball IS. This one is what a ball FEELS LIKE to hold, and it is the harder half.*

Master: *"much like the material libraries of spheres with subfolders… imagine a gumball machine of
projects. dreamballs!! …how we transact, compose, edit, trade, compare, like folder lego in 4D."*

---

## THE GUMBALL MACHINE IS NOT A METAPHOR — it is the data model, made visible

This is the find. Master's image and Merlin's `/inventoryv0` rule are **the same statement**:

> **DEFINITION** = what an asset *is*. Identity never changes.
> **INSTANCE** = who holds a *copy*. State changes, transfers.

A gumball machine is exactly that distinction rendered as an object:

- **The machine holds definitions.** The glass globe shows what *exists* — one of each, unchanging,
  visible before you commit to anything.
- **You turn the handle and receive an instance.** Yours now. You can chew it, keep it, trade it,
  lose it. **The machine is not diminished** — copying a definition costs nothing, which is true of
  digital goods and true of gumball machines and true of almost nothing else.
- **The handle is the transaction.** One deliberate physical act. Not a EULA, not a cart.

So the inventory UI does not need to *explain* definition-vs-instance. **It needs to look like a
gumball machine, and the concept arrives for free.** That is what a good metaphor buys: the user
learns the model by using the thing, never by reading about it.

---

## THE SPHERE LIBRARY — why a ball is round

Master's other reference is the material-library orb (Blender, Substance, every DCC since the 90s).
Those tools converged on the sphere for a reason worth stating:

**A sphere is the shape with no preferred orientation.** It shows a material honestly — highlight,
falloff, silhouette, all at once — with no "front" to game. You cannot make a bad material look good
by choosing a flattering angle, the way you can with a cube or a teapot.

The same honesty applies to a project ball: **a sphere preview cannot hide the back.** Which sits
well beside the rule this repo keeps re-deriving — the Compass reading `UNFORGED` rather than a
flattering zero, `/inventoryv0` showing gaps rather than a finished-looking plan.

Practically: `thumbnail-gen` already renders GLB previews. A ball's face should be **its contents,
rendered**, never a name in a box. A library of nouns you can *see* is browsable at a glance; a
library of filenames is a database you have to read.

---

## FOLDER-LEGO — already specced, and deeper than I knew

`rnd/DREAMBALL-ENCAPSULATION-RND.md` already carries the whole recursion, in one line:

> *"A ball nests balls (`contents`) → recursive dev-sandboxes (a project ball contains milestone
> balls contains task balls)."*

And the anatomy already has the layers project management needs:

```
time:   { created, milestones:[{title,at,done}], timeline }   ← the 4th dimension
ledger: { seeds, flows:[{from,to,amount,kind}], blocks }      ← transact / trade
team:   [{ userId, role, assignment }]                        ← who is on it
share:  { visibility, facets:['dev','art','product','media'] } ← the outward face
owner + provenance                                            ← sovereignty
```

**So "project management" is not a feature to bolt on. It is what a ball already is** when you look
at its `time` and `team` layers instead of only its `scene` layer. A Gantt chart and a 3D scene can
be *the same object viewed through different facets* — which is exactly what `share.facets` is for.

### The Lego property, stated precisely
Lego's power is not that bricks connect. It is that **every brick connects to every other brick by
the same stud**, so composition needs no adapters. For balls, the stud is the **content hash**: any
ball can reference any ball, because a hash is a hash. That single uniform joint is what makes
recursion free — and it is the same property that lets a satellite (Casey) dock without a schema
merger.

---

## ⚠ WHICH 4D? — this must be settled before anyone builds

Merlin logged this as a risk on 2026-08-08 and was right to:

> *"TWO DIFFERENT 4Ds are in play and conflating them would be a real error. The WSE 4th dimension
> is MOTION delta(t) — time, as in 4D Gaussian Splatting. The Compass and aepinoia `w` is a 4th
> SPATIAL axis rotated isoclinically."*

For **inventory and project management**, "4D" means **TIME** — the `time.timeline` layer: versions,
milestones, history, "show me this project in March". Scrubbing a project ball through its own
history is the useful, buildable thing.

It does **not** mean the isoclinic spatial `w` of the Compass. Both are real, both are implemented,
and mixing them would produce a beautiful demo that means nothing. **When we say a ball is 4D, we
mean it has a past.**

---

## THE FIVE VERBS — what exists, what does not

| verb | perceived as | reality |
|---|---|---|
| **compose** | snapping balls into a bigger ball | `composer.js` + `forgeobj/1` grammar — **real** |
| **edit** | opening one and changing it inside | the Forge — **real** |
| **transact** | turning the handle; an instance is yours | `ledger.flows` specced; `TRIBUTE` T1 gift-first — **designed, not built** |
| **trade** | handing a ball to someone, both provably | needs signed transfer + provenance (Limen's lane) — **not built** |
| **compare** | two balls side by side, differences lit | **nothing exists. This is the real gap.** |

### COMPARE is the missing verb, and the most valuable one
Every other verb has a precedent in this repo. Comparison has none — and it is what turns a pile
into a *library*. Concretely: **a diff for balls.** Two balls, same lineage, show me what changed —
objects added/removed/moved, milestones met, ledger flows since. `git diff` for scenes.

It is buildable *because* balls are declarative and content-addressed: diffing two JSON manifests
with stable hashes is tractable in a way that diffing two binaries is not. **The format we chose
last night is what makes this verb cheap** — that is the payoff of "a ball is a noun, never a verb".

---

## WHAT I WOULD BUILD, IN ORDER

1. **The sphere face.** Every ball renders its contents as its icon. Turns a filename list into a
   library you can scan. Uses `thumbnail-gen`, which already exists.
2. **The machine.** `/inventoryv2` grows a definitions shelf you dispense *instances* from — making
   Merlin's rule physical rather than explained. The UI teaches the model.
3. **Compare.** The missing verb. Two balls, one diff. Needs the ball hash from
   `BALL-FORMAT-EXECUTION-ROOT.md` step 1, so it comes after that.
4. **The timeline facet.** Scrub a project ball through `time.milestones` — 4D as *past*, the
   project-management view of the same object.
5. **Transact/trade.** Last, and gated: `TRIBUTE-CHARTER` says **DESIGN BEFORE COIN**, and the
   charter is still ripening.

---

## THE ONE LINE

> A ball is a **noun you can see, hold, open, and hand to someone** — and the machine that dispenses
> it teaches the whole model without a single word of documentation.

# THE SCALE POWER — a game mechanic (seed)
*(Fable · 2026-09-03 · dreamfield1 · master: "this scale aspect may become fun later as a game mechanic
where things get enormous — all from a magic power that's found in a dream ball somewhere in space")*

A seed, not a build. The scale machinery now exists (`field-lexicon.js` autoScale, `field-scale-card.js`),
and the game-mechanic reading is that the *scale law itself* becomes a power the player can wield.

## The power
**A dreamball, hidden somewhere in space, holds the Scale Power.** Picking it up grants the player control
over the `viewScale` override — the same channel the Scale Card's "reset to true" button already touches.
Things that were clamped up to be visible (a 13 cm scout drawn at 79 km apparent) can now be made **enormous
— or returned to their true, tiny, honest size** — at will.

## What it does to the existing machinery
Every piece is already in place, and none of it is decorative:

- **`autoScale(sizeM, realm, family)`** — the law that says what "true" is.
- **`viewScale`** — the override the power drives; `drawnU = trueU × viewScale`.
- **`ScaleCard`** — the readout that keeps the power honest (clamp reported, never hidden).
- **`resetFactor(trueU, drawnU)`** — already computes "shrink this back to true".

So the mechanic is literally: hold the power, drag a thing, and `viewScale` multiplies; the card shows how
many million × you just made it; "reset to true" snaps it back to the sacred number.

## Design notes
- **Enormous is not free.** The scene is float32; there is a real ceiling (the ladder's rungs exist because
  one frame cannot hold a galaxy). The power should be *felt* to strain against that ceiling — beyond the
  observer rung you'd climb to `local`/`body`/`system`, which is exactly the ladder `field-lexicon.js` already
  speaks. Enlarging past a rung's comfort is the trigger to *cross rungs*, not to break.
- **The sacred-cubit thread is the power's flavour.** Enormous and infinitesimal meet at the same constant:
  Earth radius = 10⁷ sacred cubits = 100 field units. Growing a thing until its "drawn" size is spoken in
  Earth radii (or shrinking it until it is spoken in cubits) is the whole lyric of the power.
- **The dreamball is the vessel**, consistent with the field's existing grammar (the gate births dreamballs;
  a dreamball is where a wish or a power lives). Finding it is a quest; wielding it is a verb.

## Where it would hook (later)
1. A `scale-power.js` module holding `viewScale` as player state (persisted like a wish/key).
2. The Scale Card gains a "hold and grow" gesture (drag/pinch → `viewScale`), replacing the single reset button
   with a full power.
3. The dreamball itself is a placed asset with a `sizeM` + a `power: 'scale'` flag — the Inventory Deck (#1)
   and Dreamball Composer (#5) from `X10-FIELD-FORGE-TOOLS.md` would surface it.

No build yet. This is the fun it becomes *after* the tools land.

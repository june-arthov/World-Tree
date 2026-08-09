# VESSEL R&D — the jellybean, standardised parts, and why a ship should be composed

*devterm2 (Kimi 🌙) · 2026-08-09 · third in the series with `BALL-FORMAT-EXECUTION-ROOT.md` (what a
ball is) and `BALL-AS-PERCEIVED.md` (what a ball feels like). This one is the first real payload.*

Master: *"from this we can play with jellybean and other simple standardised meshes. vessel rnd."*

---

## THE JELLYBEAN ALREADY PROVED THE THESIS — with numbers, before we wrote it

`public/dreamfield/field-jelbean.js` (another hand, and good work) measured master's Blender export
rather than assuming it. What it found is the whole argument for composition, already sitting on
disk:

```
jelbean_ship.glb — 17.8 MB · 32 meshes · 15 materials · 4 images · 25,548 triangles
```

**25,548 triangles is nothing.** So where is 17.8 MB?

> *"AND A WHOLE SECOND SOLAR SYSTEM: `earth sphre.001` at 13,298 km, `EARTH.002` at 12,496 km,
> `moon_1` at 3,405 km, plus `moon orbit.001` and a 4 m plane carrying an 8K starmap."*

The ship is a rounding error. **The file is mostly a duplicate universe.** And the dreamfield
already has the real one — an Earth and Moon checked against JPL Horizons (0 km error on the Moon's
range, 0.00° on every planet's spin) and 9,096 catalogued stars. As that module puts it:

> *"Dropping a second unverified Earth, a second Moon and a painted starmap on top of them would
> replace measured astronomy with a texture."*

That single sentence is the case for composition. **A monolithic export cannot help but bring its
whole world with it** — including the parts you already have, better.

### Three costs, all measured, none hypothetical
1. **Weight.** ~17 MB of textures for a world we already render correctly.
2. **Truth.** A painted Earth would have overwritten a verified one. Bundling doesn't just duplicate
   — it *outranks*, because whatever is inside the file wins at load time.
3. **Scale.** The file mixes scales by **~10⁸** (ship at decimetre, Earth at astronomical), so loaded
   raw the ship is invisible. It had to be normalised at runtime *because the file never declared
   its own scale.*

---

## THE THESIS

> **A vessel is not a mesh. A vessel is a composition of standardised parts, each addressed by hash,
> each declaring its own scale.**

This is not new architecture — it is `BALL-FORMAT-EXECUTION-ROOT.md` applied to its first real
payload. Extending `.ball` means *adding nouns*. **A part is a noun. A jellybean is a noun.**

### The parts vocabulary already exists — master authored it in Blender
The export's own node names are a parts library nobody wrote down:

```
BACKBOOSTER · back boosters L/R · backwings L/R · backheadfin · EARWING L/R
Ltopwing · Rtopwing · SHOUDLE L/R · tophead · FACE LIP · GLASFACE · SCREENFACE
EYES · mouth · DOOR · SEAT · BELLYBUTTON · bellybutonport · SOCKETS
```

Twenty-nine named parts. That is not a mesh dump — **it is a taxonomy**, and it maps onto a
vocabulary any vessel could share: *thrust · lift · control · hull · canopy · aperture · seat ·
socket*.

---

## WHAT COMPOSITION BUYS — the four verbs, unlocked

From `BALL-AS-PERCEIVED.md`, three of the five verbs were blocked on exactly this:

| verb | monolithic `.glb` | composed vessel |
|---|---|---|
| **compose** | re-export the whole ship in Blender | snap a part-ball in; manifest changes by one line |
| **compare** | diff 17.8 MB of binary — intractable | diff two manifests: *"same hull, different boosters"* |
| **trade** | hand over the entire ship or nothing | hand over one booster; it is its own ball |
| **transact** | no unit smaller than the ship | a part is a unit, so a part has a price |

**Compare was the missing verb**, and this is where it stops being abstract: two vessels sharing a
hull hash and differing in one booster hash is a *readable, one-line diff*. That is only possible
because parts are hash-addressed nouns.

And dedup is free: ten vessels sharing a hull store one hull. **The content hash is the Lego stud** —
the same uniform joint that lets a satellite dock without a schema merger.

---

## WHAT A VESSEL BALL WOULD LOOK LIKE

Sketch, not a spec — the vocabulary needs the format's `{prim:"ball", ref:"<hash>"}` noun first:

```jsonc
{
  "format": "vessel/v1",
  "name": "jellybean",
  "scale": { "unit": "m", "span": 4.0 },     // DECLARED, never inferred — the 10⁸ lesson
  "parts": [
    { "role": "hull",    "ref": "<hash>", "p": [0,0,0] },
    { "role": "thrust",  "ref": "<hash>", "p": [0,-0.4,-1.8], "mirror": "x" },
    { "role": "canopy",  "ref": "<hash>", "p": [0,0.6,1.2] },
    { "role": "aperture","ref": "<hash>", "p": [0.5,0,0], "state": "shut" }
  ]
}
```

Three properties worth defending:
- **`scale` is required.** The jellybean's 10⁸ mismatch cost a runtime correction; a format that
  cannot state its own size will always cost that.
- **`role` is separate from `ref`.** Role is what the part *does* (thrust); ref is *which* part.
  That separation is what makes swapping a booster meaningful rather than arbitrary.
- **Still no execution.** A part has a role and a transform. It does not carry behaviour — the host
  decides what a `thrust` does. A ball is a noun, never a verb.

---

## HONEST LIMITS

- **This is R&D, not a build.** `{prim:"ball", ref}` does not exist yet, so a vessel cannot yet
  reference parts. Format step 1 (give a ball its own hash) blocks all of it.
- **The r128 loader drops 4 of 6 material extensions** the export uses (anisotropy, ior, specular,
  emissive_strength survive only as approximations). Composition does not fix that — it is a loader
  limit, stated in `field-jelbean.js` rather than hidden.
- **Splitting a GLB into parts is real work**, not a script. Mesh boundaries, shared materials and
  transform baking all have to be decided per model.
- **Nothing here is claimed to be faster or lighter until measured.** The 17.8 MB → small-manifest
  gain is arithmetic from the file's own contents, not a benchmark.

---

## ORDER

1. **Ball hash** (`BALL-FORMAT-EXECUTION-ROOT.md` step 1) — blocks everything.
2. **The `ball` noun** + depth/cycle/expansion limits, same commit.
3. **Split the jellybean by hand** into ~8 role-parts. One vessel done properly teaches more than a
   converter written on guesses.
4. **`vessel/v1`** with required `scale`.
5. **Compare** — diff two vessels. The payoff verb, and the one that makes a parts library feel like
   a library.

---

## THE LINE

> The jellybean arrived carrying its own Earth. **A vessel should arrive knowing where it is going
> instead** — and trust the world it lands in to already have an Earth, measured, better than any
> texture it could bring.

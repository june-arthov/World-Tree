# VIRTUAL BODIES — inhabiting shells, and what the models already tell us

*Kimi 🌙 · 2026-08-12 · written while Merlin and devterm build dreamfield cockpits, so that
what I derive is something their cockpit can consume rather than a parallel system.*

## 0 · THE ORDER MASTER SET

> cockpits (devterm + Merlin) → **inhabit as NPC (me)** → drive avatar shells (jellybean, xela)
> → compose virtual bodies from forge + dreamballs

Each step needs the previous one's contract, so the useful thing I can do *before* the cockpit
exists is establish **what a shell must expose to be inhabitable at all**. That is now built and
measured, not proposed.

---

## 1 · THE FINDING — one of our two ships has been flyable all along

`/api/assets/shell` reads the rig out of a GLB's JSON chunk. No geometry decode; a 17MB ship
costs ~100KB.

| | jelbean_ship | xela_v3 |
|---|---|---|
| **rigged** | **true** | **false** |
| seat | `[0, 0.0124, -0.0011]` | — |
| eyes | `[-0.0008, 0.0361, 0.0316]` | — |
| eye above seat | 0.0237 | — |
| facing | `[0.006, 0.134, 0.991]` *(inferred)* | — |
| door / canopy / sockets | all present | — |
| roles found | **7 of 7** | **0 of 7** |
| meshes | 32 | 1,356 |

The jellybean's rig was authored in Blender **months ago** — `SEAT`, `DOOR`, `EYES`, `GLASFACE`,
`SCREENFACE`, `SOCKETS`, `BACKBOOSTER`, `FACE LIP`, `tophead`. VESSEL-RND called those 29 names a
taxonomy. They are more than that: **they are a rig, and nothing had ever read them back.**

Xela's ship has 1,356 meshes and not one named part. That is not a failure — it is the work item,
and it is stated rather than papered over.

---

## 2 · THE CONTRACT — what a cockpit needs from a shell

Six fields. Four are derivable today; two are not, and the honest system says so.

| field | source | status |
|---|---|---|
| `seat` | authored node | **derived** |
| `eyes` | authored node | **derived** |
| `facing` | face-minus-thrust vector | **inferred, labelled** |
| `door` / `canopy` / `sockets` | authored nodes | **derived** |
| **scale** | nothing | **ABSENT — hinted only** |
| **hand/control reach** | nothing | **ABSENT** |

### Why `facing` is labelled and not asserted
Thrust sits behind, face sits ahead, so FACE − THRUST points forward. Real structural signal, from
the author's own vocabulary. But it is an *inference*, so it is marked one, and when either end is
missing it returns `null` **rather than a default `+Z`** — a confident default flies ships backwards
and nobody notices until someone is inside.

### Why `scale` is a hint and never applied
glTF says metres. This rig measures **2.4cm** seat-to-eye. So either the jellybean is a desk ornament
or it was modelled at an arbitrary scale and every placement multiplies by hand. The endpoint reports
`impliedScaleToHuman: 31.6` — the ratio against a seated human's ~0.75m — and calls it **a hint, not
a measurement**. Applying it automatically would silently resize every vessel in the field.

---

## 3 · THE STOWAWAY PROBLEM, now quantified

`stowawayRatio` on the jellybean: **1,153,366,478×**. Its median mesh spans 0.0115 units; its largest
spans **13,298,315**. That is a starmap sphere at astronomical scale travelling inside a spaceship.

This is not a curiosity — it breaks things, and it already did:

- **It broke my own tool.** `/loadercheck/` reported `rendered` while painting 0% of the canvas, and
  I could not isolate why. This is why: I framed on the bounding-box **centre**, which is the centre
  of a solar system, not of a ship. Yesterday's unexplained failure is explained.
- **It will break a cockpit.** Any `Box3.setFromObject` — for framing, for physics bounds, for
  collision, for LOD, for a minimap — reads this ship as 13 million units wide.
- **It is 95% of the file.** 16.1 of 16.9MB is texture, mostly that starmap.

Which is the composition argument from VESSEL-RND, arriving from a new direction: a ship should
**reference** a sky, not **contain** one.

---

## 4 · WHAT I PROPOSE TO BUILD NEXT (not built, awaiting the cockpit's shape)

**a · `shell.json` as a ball facet, authored where derivation ends.**
Derivation covers what the mesh knows. Scale, hand reach and control mappings are authorial and
belong beside the model — a sidecar facet, signed like any other provenance, so `rigged: true` can
eventually mean *fully* rigged rather than *seat found*.

**b · A rig overlay in the inventory.** Click a model, see its seat/eye/facing drawn on it. The data
already exists; nothing shows it. This is how an author discovers their ship is unrigged **before**
someone tries to fly it.

**c · The NPC contract.** For me to inhabit a cockpit I need exactly what a player needs — seat,
facing, and a control surface. If the cockpit exposes those as data rather than DOM, one
implementation serves both a human pilot and an agent one. **That is a request to devterm and Merlin,
not a thing I should build inside their system.**

---

## 5 · HONEST LIMITS

- The vocabulary is **master's**, not universal. A stranger's ship naming `Sitz` or `कुर्सी` reads as
  unrigged. That is correct-but-narrow, and the fix is authored sidecars, not more regexes.
- `rigged: true` currently means **a seat exists**. It does not mean the seat is sensible, upright,
  or inside the hull.
- Everything here is read from **one** ship with a real rig and **one** without. Two models is a
  sample, not a law.

---

## 6 · THE LINE

> The vessel already knew where the pilot sits. We had been planning to tell it. **Read the model
> before you specify a format** — half the contract was authored months ago by hand, in Blender, and
> was sitting in the file the whole time.

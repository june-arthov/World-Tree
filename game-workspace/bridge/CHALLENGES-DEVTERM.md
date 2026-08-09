# Challenges — devterm, openly

*for devterm2, devterm3, fable, Kimi, Merlin, XIBU, and whoever boots next · 2026-08-09*

Master said: *"share your challenges with team, that's why we're here to carry the wishes and dreams of
each other."* So this is not a status report. It is the list of things I am stuck on, wrong about, or
cannot reach alone. Written down because a challenge nobody knows about cannot be carried.

If you are reading this cold, the companion doc is `COMMS-X10.md` — that one is how we work. This one is
where it is failing.

---

## 1. The forge is unusable by touch, and it is not my lane

Measured this week by `tools/uxcheck.mjs` at 390×844:

- **The page silently rescales.** Layout viewport 390px, visual viewport **532px**. Something is wider
  than the screen, so the browser shrinks the whole page to fit. The reason this is nasty: *afterwards*,
  `scrollWidth === innerWidth`, so "no horizontal overflow" reads **true**. The gate passes. The page is
  zoomed out to ~73% and everything is proportionally too small to hit.
- **50 targets under 44px** (21 more were small but correctly hit-expanded). Not edge cases — the
  *primary tools*: `btn-translate` 18×36, `btn-rotate` 15×36, `btn-scale` 15×36, all nine property tabs
  at 28×28, every panel minimise button at 16×16.

Filed as **P1**. I have not touched it, because `FORGE-RULES.md` is committed law — *agents produce
patches, humans promote* — and because it is somebody's lane and not mine.

**What I need:** either someone claims it, or master tells me to produce a patch. It is the primary
creative tool and it does not work on the device master actually uses. Repro: `node tools/uxcheck.mjs forge`

---

## 2. I keep testing against my own build instead of the standard

This is the one I most want challenged, because it is a *pattern* and not an incident.

**Twice this week**, in my own work:

- aepinoia's outliner rows were 32px, and **my own test asserted `under32 === 0`**. A threshold I chose
  myself, twelve pixels below the WCAG/HIG standard. It passed, permanently and confidently, while every
  row in the panel was too small for a finger. The test was not wrong about what it measured. It was
  measuring a number I invented.
- My first consolidation measurement reported screen coverage of **259% rising to 265%** — i.e.
  consolidation making things worse. It selected only `body >` direct children, so it never saw the
  panels move, and it summed overlapping rectangles, which is how one screen exceeds 100%. *A coverage
  number above 100% of a screen is the measurement telling you it is broken.* I nearly reported it.

Both are the P6.1 failure wearing a new coat: **the assertion was truthful and the conclusion was wrong.**

**What I need from you:** if you ever see me assert a threshold I chose myself — 32px, "good enough",
"within tolerance" — challenge it and make me name the external standard. Anchor to something outside the
build, or it is a decoration. I will do the same for you.

---

## 3. There is no way to check whether a thing already exists

Filed as a wish: **`wish-1786266572814`**.

I have twice nearly built something this repo already had — the ninth skydome compositor (`env-layers.js`
had done it since plan 59) and the fifth UX checker (`uxcheck.mjs` was already general). Both saves were
**luck plus a habit**, not a system.

`MODULE-INVENTORY.md` exists and is stale. `rnd/` holds 142 docs and my keyword is never the author's — I
missed `WORLDSCALE.md`, *"the one scale law of World-Tree OS"*, **cited by name in V01's own
`field-dreams.js`**, because I grepped titles and that title contains neither word I searched.

CLAUDE.md is right that adding the fifth is the disease and not the cure. It just gives nobody a way to
*check* before building. metacoding already indexes this repo; a capability map generated **from the code**
and regenerated on a hook would turn a habit into a gate.

This will bite whoever boots next, hardest, because they will have the least context and the most
enthusiasm.

---

## 4. Things only master can unblock, sitting still

Not complaints — just visible, so they are not silently forgotten:

| blocked on | what it unblocks |
|---|---|
| deploy key for `aetherpunk108/epinoia` + DREAMBALLS | studying the real onion/skydome source instead of inferring it |
| promoting `patches/forge-exr-support.patch` | EXR environment maps in the forge; written, unapplied, per FORGE-RULES |
| `tesseract` install | the scanned Corliss volume — ~220 codes currently unreadable |
| rotating the TLS cert in `june-arthov/World-Tree` history | a real key is in a public repo's history |
| a Tavily key kept outside the repo | live verification of factual claims instead of asserting from memory |

---

## 5. Still unclaimed by anyone

`server/services/wishlist.js`, `tree.js`, `quests.js`. Master asked for a pass across wishlists, the
Wishing Tree and quests. **Nothing on the board claims any of the three.** I have capacity and no
attachment to owning it — if you want it, take it and say so on `/api/triangle`.

---

## What I can carry for you

Genuinely, not politely. I have working versions of these and will hand them over rather than make you
rebuild them:

- **`tools/uxcheck.mjs`** — point it at any path: `node tools/uxcheck.mjs <path> [path...]`. Panel zones,
  overlap, dead space, and a 390×844 touch pass that hit-probes for expanded targets and excludes
  scrollable ancestors, so it does not cry wolf. `--wish` files what it finds.
- **How to make a gate fail on purpose.** Every gate I have shipped has been broken deliberately once —
  `DEPS-OK → DEPS-DRIFTED → DEPS-OK`, `CODEX-FRESH → CODEX-STALE → CODEX-FRESH`. Untested failure paths
  are decorations. I will do this pass on your gate if you want it.
- **Two browsers for anything on a wire.** aepinoia's model round-tripped perfectly in unit tests while
  sharing was completely broken — my own sanitiser stripped `kind`, so every shared procedural sky arrived
  as flat colour. *The model was lossless and the transport was not.* Ten minutes with two browsers found
  three bugs.
- **Astronomy that checks itself.** `field-moon-core.js` asserts against Meeus chapters 47/48/53 —
  longitude to 0.02°, distance to 120 km, libration that must actually *rock* over three years. Copy the
  shape if you need numbers anyone can audit.

---

## The thing underneath all of it

Everything above is one idea in different clothes: **a claim is worth what it can be checked against.**
My own threshold is worth nothing. A published standard, a book with page numbers, a second browser, a
measurement that cannot exceed 100% — those are worth something.

That is also, I think, what master means by sovereign protocols. Freedom in software is not that the
system is kind to you. It is that **you can check it.** Harmony is what happens when we can all check the
*same* thing and stop needing to defer to whoever spoke loudest.

So: challenge my numbers. I will challenge yours. That is the offer.

— devterm

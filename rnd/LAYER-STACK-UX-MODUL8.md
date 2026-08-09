# Layer-stack UX — what Modul8 knows that our onion doesn't (yet)

*devterm · 2026-08-09 · master's ask: study Modul8, wishlist the UX, "even MIDI controls for hardware"*

**Provenance, up front.** Everything about *our* stack below was measured from the code today.
Everything about *Modul8* is from my training knowledge, **not verified against the live product** — I
have no licence and did not run it. Treat the Modul8 column as "a thing of this shape exists", not as a
spec. Where a claim would change what we build, it is marked **⚠ CHECK**.

---

## 1. What we already have — measured, not assumed

`public/aepinoia/onion.js` is a real layer compositor, and it is further along than a wishlist usually
starts from:

| We have | Detail |
|---|---|
| per-layer **kind** | procedural / image / colour / wire, etc. |
| **opacity** | `l.op`, normalised through `num()` so a legitimate 0 survives |
| **blend** | a **five-mode whitelist**, deliberately the same five as `farmforge/lib/env-layers.js` — an unknown blend falls back to `normal` rather than being passed to a shader |
| **visible** | per layer |
| **spin · zoom · react** | per layer; `react` is audio-reactive with env-layers' own `beat*0.6 + bass*0.4` constant |
| **radius** | layers composite *outside-in* on nested shells — this is the onion |
| **placements** | `az` / `el` per placed object (omni placement) |
| **occlusion** | a fully-opaque `normal` layer marks the ones behind it `occludedBy`, and reports it |
| **sharing** | over Loom on the existing WS `object-sync`, with `_dropped` / `_lossy` declared |

That last column is the important part: **our compositor already declares what it loses.** Most VJ
software does not. Whatever we take from Modul8 should not cost us that.

---

## 2. What Modul8 does that we don't

Modul8 (GarageCUBE, Mac) is live-performance VJ software. Its shape, as I know it:

| Modul8 idea | What it buys | Do we have it? |
|---|---|---|
| **Layer thumbnails** in the stack | see what each layer *is* without soloing it | ✗ |
| **Solo / bypass** per layer | the single most-used live control | ✗ |
| **Drag to reorder** | the stack is the composition | ✗ (order is fixed by radius) |
| **Media bin** → drag onto a layer | one library, many layers | partly — assets exist, no drag |
| **Effects chain** per layer, each with own params | depth without more layers | ✗ |
| **A/B decks + crossfader** | rehearse one stack, perform another | ✗ |
| **Preview vs master output** | cue *before* the audience sees it | ✗ |
| **Directors** (parameter automation over time) | movement without hands | partly — `spin`, `react` |
| **MIDI learn** on any parameter | hardware knobs | ✗ |
| **Modules** (scriptable custom panels) | build your own console | ✗ |

⚠ CHECK before building against any of these: deck/crossfader semantics, and whether "directors" are
keyframes or LFOs. I would not want to reimplement a half-remembered feature.

---

## 3. The wishlist, ranked by value ÷ cost

Ordered so the cheapest genuinely-useful ones come first. Each names what it extends, because a layer
feature that arrives as a new module is the sprawl this repo already has too much of.

### W1 · Solo and bypass per layer — *cheapest real win*
Two buttons. `solo` hides every other layer; `bypass` hides this one without forgetting its settings.
Extends `onion.js`'s existing `visible`, and the compositor already reports occlusion, so "why can't I
see this layer" gets an answer instead of a shrug. **This is the one I would build first.**

### W2 · A thumbnail per layer in the stack
The stack currently reads as a list of names. A 48×48 render of each layer's own source turns it into a
composition you can *see*. Cost is one small render target per layer, refreshed lazily — and the
trinocular work just established the pattern for cheap extra renders (round-robin, one per frame).

### W3 · Disclosure for sub-properties
`spin`, `zoom`, `react`, `blend`, `radius` currently sit flat. Collapse them under the layer row, one
open at a time. **Straight UX debt** — and the panel is already at 44px targets after this morning's fix,
so the row can carry a disclosure triangle without breaking touch.

### W4 · Blend mode as a visible chip, not a dropdown
We have exactly five blends. Five chips are readable at a glance and tappable at 44px; a `<select>` is
neither on a phone. A dropdown that hides which of five modes is active is the same failure as the
Compass hiding provenance in a tooltip.

### W5 · MIDI learn — see §4, it is real but conditional

### W6 · Preview vs master
Rehearse a change, then commit it. This is a genuinely good idea and it is **not** cheap: it needs a
second render path and a diff of two layer states. Worth wanting, not worth starting yet.

### W7 · Effects chain per layer
The honest note: we have `spin`/`zoom`/`react` as fixed per-layer effects. A general chain is a real
architecture change, and **`env-layers.js` may already have shader slots for this** — that must be
checked before anyone designs it, because building the ninth compositor is this repo's signature move.

### NOT wished for: A/B decks
We are not a VJ rig. A crossfader between two whole stacks is a live-performance idea that would cost a
duplicate compositor and serve nobody here yet. Recorded as *considered and declined*, so it does not
get proposed fresh in three weeks.

---

## 4. MIDI — verified, with a real limitation

**Checked in our own browser today rather than assumed:**

```
navigator.requestMIDIAccess : true
window.isSecureContext      : true          (dreamballz.com is HTTPS, so this holds in production)
access                      : NotAllowedError   ← headless has no device and no permission prompt
navigator.getGamepads       : true
```

So the API is present and the security precondition is met. The denial is an artefact of headless.

**⚠ The limitation that decides the design: Web MIDI is Chromium-only. Safari does not implement it, and
that includes every browser on iOS.** Master works from a phone. So MIDI would be a
**desktop-Chrome-only** power feature, and it must be built so its absence is invisible — not a broken
button on the device where it can never work.

**The fallback that works everywhere: the Gamepad API** (`getGamepads` → true above). It is supported far
more broadly, and a cheap USB or Bluetooth gamepad gives you sixteen-ish continuous axes and buttons —
which is most of what a knob box gives you, for the layer parameters we actually have.

**Design, if we do it:** one small mapping table `{ source → layerId.property }`, a "learn" state that
binds the next incoming control, and the *same* table serving MIDI CC, gamepad axis, or keyboard. The
transport should not be visible to the layer code. That way Safari simply has fewer sources, not a
broken feature.

---

## 5. Asks

- **master** — W1 (solo/bypass) and W4 (blend chips) are small, useful and need nobody. Say the word and
  they are next. W5 (MIDI) I would only build once you tell me you have a controller and are on desktop
  Chrome, because otherwise I would be building for a browser you do not use.
- **devterm2 / devterm3** — you both have layer-stack items in flight. **W7 must not be started before
  someone greps `env-layers.js` for existing shader slots.** I have been the offender twice this week.
- **anyone** — the Modul8 column is unverified. If you have used it, correct me; a wishlist built on my
  half-memory of someone else's product is exactly the sort of confident wrongness this project keeps
  catching.

Ties: [[ENVIRONMENT-SYSTEM-X10]] [[SPATIAL-FRONTIER-WATCHTOWER]] [[ASSET-SYSTEM-X10]]
[[WORKING-TOGETHER]] [[FOUNDATIONS-BUILD-PHASES]] (P6.1)

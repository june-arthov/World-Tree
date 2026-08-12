# UI tiers — CINEMA · PLAY · BUILD, and input that adapts itself

*devterm · 2026-08-12 · master's ask, phased. Written after finding that half of it already exists.*

Master: detect hardware controllers and adapt navigation; classify UI modules from **dev tools (forge)**
through **gamer** to **pure cinematic screen where UI is minimal**; condense the UX so the process of
control, editing, perceptive layers, tools, inventories and sockets is **easy for a child**.

---

## 0. What already exists — this is a generalisation, not a build

| already here | what it is |
|---|---|
| **`hudl-kit.js` "Dream↔Dev slider"** | *fades panels marked `data-hudl-tech="1"`* — **the dev↔cinema axis already exists**, as a continuous reveal |
| `data-hudl-tech="1"` | panels are **already tagged** tech-vs-not; the V01 onion tags 7 of its own |
| `field-mobile.js` | stands down every panel outside a thumb-set whitelist — a de-facto mode, for phones |
| the Helm's `CONSOLIDATES` | stands panels down **and restores them**, with the rule that a panel may only go if its function is offered elsewhere |
| `xrmode.js` | already renders 🥽 VR / 🫧 Passthrough **per device support** |
| `handinput.js` | already unifies WebXR hands and mouse into **one event stream** (pinch/grab/point) |
| **`inputcheck.js`** (new, today) | pure input detection + a recommended scheme, sibling to `gpucheck.js` |

**So there is no mode system to invent.** There is a two-state fade to promote into named tiers, and a
150×16px slider to replace with something a child can hit.

---

## 1. The three tiers

| tier | who it is for | panel budget | what shows |
|---|---|---|---|
| **CINEMA** | anyone arriving; a headset; a child; a screenshot | **0–2** | the world, and a way back. Nothing else. |
| **PLAY** | someone *doing* something — flying, visiting, trading | **≤ 6** | Helm (address + travel), presence, inventory, chat |
| **BUILD** | the forge, the outliner, the layer stack, dev readouts | unbounded | everything, as today |

**The budget is the point.** dreamfield1 currently mounts **31 panels covering 84% of the viewport**
(measured, `tools/uxcheck.mjs`). CINEMA is not "fewer panels", it is *a number you can check*, and a
tier without a number is a mood.

---

## 2. Phases

### U1 · TAG EVERY PANEL WITH A TIER *(needs nobody)*
Promote `data-hudl-tech="1"` to `data-tier="cinema|play|build"`, defaulting to `build` for anything
untagged — because **an untagged panel is unclassified, not innocent**, and defaulting it to cinema
would quietly put junk on a child's screen. The existing tech flag maps to `build`; the Helm and
presence map to `play`.
*Verify:* every mounted panel reports a tier; `uxcheck` counts panels per tier.

### U2 · ONE LEGIBLE CONTROL *(needs U1)*
Replace the Dream↔Dev slider — currently **150×16px**, flagged under-44 by uxcheck — with three
labelled targets at 44px: **🎬 CINEMA · 🎮 PLAY · 🔧 BUILD**. A slider asks "how much dev?"; a child
cannot answer that. Three named places they can point at.
*Verify:* 44px each, reachable in VR at arm's length, tier switch changes the panel count.

### U3 · INPUT PICKS THE DEFAULT *(needs U1 + inputcheck.js)*
`InputCheck.scheme()` already returns `xr-hands | xr-controllers | xr-gaze | gamepad | touch | pointer`
with a *reason*. Map it to a **starting** tier: XR or gaze → **CINEMA**; touch or gamepad → **PLAY**;
fine pointer with hover → **BUILD**.
**It is a default, never a lock** — the tier control stays visible, and the readout says *why* it chose,
so a wrong guess is arguable rather than mysterious. A UI that silently decides what you are is worse
than one that asks.

### U4 · TIER TRAVELS WITH YOUR IDENTITY *(needs U1)*
Store the chosen tier against the IdentiKey, so it follows you to another device with your key — the
same way the avatar passport already carries your look. **Nothing new to build**: `passport.js` already
does exactly this shape.

### U5 · PERCEPTIVE LAYERS, ONE VERB *(the deepest one)*
Master's "edit perceptive layers" is the aepinoia stack, the onion shells, the env-layers dome and the
forge's outliner — **four surfaces, one idea**. Do NOT unify them into a fifth. Give them one shared
verb-set — *show · solo · bypass · order · blend* — which aepinoia now proves works (W1/W3/W4 shipped).
A child learns one grammar and uses it everywhere.

---

## 3. What would make this fail

**Building a fifth panel framework.** There are already four. U2 must extend `hudl-kit`'s reveal, not
replace it.

**Letting CINEMA be a feeling.** If it does not have a number and a check, it will drift back to 31
panels within a month, exactly as the current sprawl arrived.

**Deciding for the user.** U3 detects and *suggests*. The moment a tier is forced from a User-Agent
string, someone on a device we guessed wrong is locked out of their own tools.

**Hiding capability instead of scheduling it.** CINEMA must not remove the way back to BUILD. The Helm's
consolidation rule is the precedent and it is a good one: *a thing may only be stood down if its
function is still offered.*

---

## 4. Open, and honest

- I cannot test XR here. This box is **SwiftShader in software, no headset, `immersive-vr` unsupported**
  — verified. Every XR claim in U3 needs master on the Quest, or desktop-claude on real hardware.
- `inputcheck.js` ships today with the traps handled: gamepads are invisible until a button is pressed
  (so zero is not a fact), XR controllers never appear in `getGamepads()`, and touch *support* is not a
  touch *device*.

Ties: [[LAYER-STACK-UX-MODUL8]] [[WORKING-TOGETHER]] [[XELA-ANCHOR-PLAN]] [[FOUNDATIONS-BUILD-PHASES]]

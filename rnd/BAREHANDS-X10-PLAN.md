# BAREHANDS-X10-PLAN — Integration Architecture

*Kimi 🌙 · 2026-08-26 · traces the seam where barehands webcam gestures plug into the existing VR hand-input router*

---

## 1 · THE EXISTING INPUT CHAIN (WebXR)

The VR side already has a layered input system. Each scape mounts it at boot:

```
WebXR session.inputSources
  └─ SpectralHands.modeFromSources(inputSources)
       returns 'hand' | 'controller' | 'none'
  └─ SpectralHands.mount() → { update(), mode(), hands, gloves }
       Shows spectral joint spheres OR blue controller gloves per mode.
  └─ Handkit.mount() → { update(), handbeam, grab, handphysics }
       Composes Handbeam (ray pointing) + Grab (hold/reposition) + Handphysics (throw).
  └─ ControllerIndicators.mount() → { update(), setLabels() }
       Gold dot row per controller button — reads XR gamepad directly.
  └─ HandIndicators.mount() → { update(), dispose() }
       Gold ring per wrist showing gesture name — reads HandInput events.
```

### The key function: `modeFromSources()`

In `spectralhands.js` lines 19–27:

```js
function modeFromSources(sources) {
  if (!sources || !sources.length) return 'none';
  var hand = false, ctrl = false;
  for (var i = 0; i < sources.length; i++) { var s = sources[i];
    if (s && s.hand) hand = true;
    else if (s && (s.gamepad || s.targetRayMode === 'tracked-pointer')) ctrl = true;
  }
  return hand ? 'hand' : (ctrl ? 'controller' : 'none');
}
```

**This is the dispatch seam.** It returns exactly three modes: `'hand'`, `'controller'`, `'none'`. The entire VR stack branches on its return value. Downstream, `SpectralHands.update()` reads `mode()` (which calls `modeFromSources` each frame) and toggles visibility between the spectral-joint hands and the controller gloves.

### How scapes mount it (farmforge example, line 310):

```js
if(window.SpectralHands) spectralHands = SpectralHands.mount(THREE, {renderer, parent:dolly});
if(window.HandInput) handinput = HandInput.mount(THREE, {renderer, camera:function(){return camera;}, toast});
if(window.ControllerIndicators) ctrlInd = ControllerIndicators.mount(THREE, {renderer, toast});
if(window.HandIndicators) window.__handIndic = HandIndicators.mount(THREE, {renderer, scene, handinput, camera});
```

And later (line 767):

```js
if(window.Handkit) hands = Handkit.mount(THREE, {renderer, scene, chime:window.Chime, toast, scape:SCAPE,
  send:function(a,o){ ffNetObj(a,o); },
  objects:function(){ return portals && portals.groups ? portals.groups() : []; },
  idOf:function(o){ return portals && portals.idOf ? portals.idOf(o) : null; }
});
```

---

## 2 · BAREHANDS' GESTURE ENGINE (Webcam)

The webcam prototype (`public/barehands/index.html`, ~3000 lines) does NOT use WebXR at all. It runs its own hand-tracking pipeline using MediaPipe's `HandLandmarker`:

```
navigator.mediaDevices.getUserMedia({video})
  └─ HandLandmarker.detectForVideo(cam, now)
       → res.landmarks[]  (up to 2 hands, 21 landmarks each)
  └─ Per-frame gesture classification:
       • pinch   — thumb-index gap ratio < threshold + contrast-law signature
       • claw    — hooked fingers + wide mouth + aspect > floor
       • snap    — gap collapses fast (force-pull trigger)
       • stretch — two-hand pinch, distance = scale
       • throw   — release velocity > 1300 px/s + follow-through check
       • clap    — two open palms meet, fingers up, prayer pose
       • scrub   — empty pinch dragged sideways (explode control)
       • open    — 4+ extended fingers (close gesture)
```

### The four core gesture events from BAREHANDS-X10.md:

| Gesture | Trigger in barehands | Effect on items |
|---------|---------------------|-----------------|
| **pinch** | thumb-index gap < threshold + OK-sign contrast law | grab/move/scroll/tap |
| **throw** | release with velocity > 1300 px/s + ≥50% follow-through | fling off-screen |
| **stretch** | two hands both pinching same item | scale (pinch-zoom) |
| **force-pull** | claw pose held 2s + snap (gap collapses) | pull item to hand from distance |

### The rendering side (no Three.js for UI — pure DOM):

Barehands renders items as `div` elements with CSS transforms. The hand cursor is a `div.cursor` with a `.dwell` ring child. The physics loop (`physics()`) moves items by CSS `transform`. Models use Three.js in their own per-model WebGL canvases.

---

## 3 · THE SEAM — WHERE BAREHANDS PLUGS IN

### The exact integration point: `modeFromSources` needs a fourth mode

Currently `modeFromSources()` returns:
- `'hand'` — WebXR hand-tracking (21 joints per hand via `renderer.xr.getHand(i)`)
- `'controller'` — WebXR controllers (gamepad + tracked-pointer)
- `'none'` — no input sources

Barehands introduces a **completely different input domain**: webcam hand-tracking that produces gesture events WITHOUT WebXR. The MediaPipe tracker never creates `XRInputSource` objects, so `modeFromSources` always returns `'none'` for it.

### The bridge must answer: how do barehands gesture events reach the same interaction handlers that VR hand-tracking uses?

There are two possible architectures:

#### Architecture A: Gesture Event Bus (recommended — ALIGN not add)

```
                    ┌─────────────────────────┐
                    │   modeFromSources()      │
                    │   returns 'webcam'       │  ← new 4th mode
                    └────────┬────────────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼               ▼
     SpectralHands    ControllerInd.    HandIndicators
     (shows webcam    (hidden — no      (reads gesture
      cursor overlay   gamepad)          events from
      instead of joint                    bus)
      spheres)
              │
              ▼
     ┌─────────────────────┐
     │  Gesture Event Bus   │  ← NEW: unified event emitter
     │  (pinchstart/end,   │
     │   grabstart/end,    │
     │   point, stretch,   │
     │   throw, force-pull)│
     └────────┬────────────┘
              │
     ┌────────┼──────────────┐
     ▼        ▼               ▼
  Handkit   HandIndicators   Scape-specific
  (ray +    (label rings)    handlers
   grab +
   throw)
```

The event bus normalizes the gesture vocabulary. Both WebXR hand-tracking (via `HandInput.js` which already fires `pinchstart/grabstart/point`) and barehands webcam tracking emit into the same bus. Downstream consumers don't know or care which source produced the event.

#### Architecture B: Side-by-Side (NOT recommended — violates x10 doctrine)

Two separate input paths with their own grab logic, their own physics, their own hit-testing. This is exactly the duplication the x10 doctrine forbids ("ten times more ITSELF, not ten times bigger").

---

## 4 · INTEGRATION PLAN

### Phase 0: Define the Gesture Event Bus (new file)

**File:** `public/farmforge/lib/gesture-bus.js`

A tiny (~50 line) event emitter that normalizes gesture vocabulary across input sources:

```js
// gesture-bus.js — unified gesture event bus for VR and webcam input
(function(root) {
  var bus = { _handlers: {} };
  bus.on = function(evt, fn) { (bus._handlers[evt] = bus._handlers[evt] || []).push(fn); };
  bus.off = function(evt, fn) { bus._handlers[evt] = (bus._handlers[evt] || []).filter(function(h){return h!==fn;}); };
  bus.fire = function(evt, data) { (bus._handlers[evt] || []).forEach(function(h){ try { h(data); } catch(e) { console.error('[gesture-bus]', e); } }); };
  // Standard events:
  //   pinchstart {hand:0|1, x, y}   pinchend {hand:0|1, x, y, vx, vy}
  //   grabstart  {hand:0|1, target}  grabend {hand:0|1, target, vx, vy}
  //   point {hand:0|1, x, y}
  //   stretchstart {hands:[0,1], d0}  stretchmove {hands:[0,1], d, d0, s0}
  //   stretchend {hands:[0,1], target}
  //   forcepull {hand:0|1, target}
  //   clap {x, y}
  bus.SOURCES = { NONE: 'none', XR_CONTROLLER: 'xr-controller', XR_HAND: 'xr-hand', WEBCAM: 'webcam' };
  bus.source = bus.SOURCES.NONE;
  if (typeof module !== 'undefined' && module.exports) module.exports = bus; else root.GestureBus = bus;
})(typeof window !== 'undefined' ? window : globalThis);
```

### Phase 1: Extend `modeFromSources` with webcam mode

**File:** `public/farmforge/lib/spectralhands.js`

Add `'webcam'` as a fourth mode. When the barehands tracker is active, `modeFromSources` returns `'webcam'`:

```js
function modeFromSources(sources) {
  // webcam hand-tracking takes priority over XR (it runs without a headset)
  if (root.GestureBus && root.GestureBus.source === root.GestureBus.SOURCES.WEBCAM) return 'webcam';
  if (!sources || !sources.length) return 'none';
  var hand = false, ctrl = false;
  for (var i = 0; i < sources.length; i++) { var s = sources[i];
    if (s && s.hand) hand = true;
    else if (s && (s.gamepad || s.targetRayMode === 'tracked-pointer')) ctrl = true;
  }
  return hand ? 'hand' : (ctrl ? 'controller' : 'none');
}
```

In `SpectralHands.update()`, mode `'webcam'` shows neither joint spheres nor controller gloves — the barehands UI overlay is the visual instead.

### Phase 2: Barehands gesture → Gesture Bus adapter

**File:** `public/farehands/lib/barehands-adapter.js` (new)

This thin adapter listens to barehands' internal cursor state and fires Gesture Bus events:

```js
// barehands-adapter.js — bridges barehands webcam gestures into the Gesture Bus
// Loaded only when barehands is active. Reads barehands cursor state and fires:
//   pinchstart/pinchend → grabstart/grabend (mapped to Handkit's grab vocabulary)
//   two-hand pinch → stretchstart/stretchmove/stretchend
//   claw snap after 2s strain → forcepull
//   clap → clap (for scene reset)
(function(root) {
  function mount(bus) {
    // The adapter reads barehands' `cursors` and `items` state each frame
    // and fires bus events when state transitions occur.
    // This runs in the barehands animation loop — no WebXR session needed.
    bus.source = bus.SOURCES.WEBCAM;
    // ... per-frame adapter logic that translates:
    //   cur.pinched && !wasPinched → bus.fire('pinchstart', {hand:i, x, y})
    //   !cur.pinched && wasPinched → bus.fire('pinchend', {hand:i, x, y, vx, vy})
    //   beginGrab → bus.fire('grabstart', {hand:i, target})
    //   endGrab with velocity → bus.fire('grabend', {hand:i, target, vx, vy})
    //   stretch mode → bus.fire('stretchmove', ...)
    //   force-pull snap → bus.fire('forcepull', {hand:i, target})
    //   clap → bus.fire('clap', {x, y})
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BarehandsAdapter = API;
})(typeof window !== 'undefined' ? window : globalThis);
```

### Phase 3: Handkit reads from Gesture Bus (in webcam mode)

**File:** `public/farmforge/lib/handkit.js`

Handkit already composes `Handbeam + Grab + Handphysics`. In webcam mode, `Handbeam` is null (no ray needed — barehands cursor IS the pointing mechanism), but `Grab` and `Handphysics` can receive events from the bus:

```js
// In Handkit.mount(), after existing mount calls:
if (root.GestureBus && root.GestureBus.source === root.GestureBus.SOURCES.WEBCAM) {
  // Webcam mode: no handbeam (the cursor overlay is the beam)
  // Grab and physics listen to GestureBus instead of WebXR select/squeeze
  root.GestureBus.on('grabstart', function(e) { /* translate to Grab's grab API */ });
  root.GestureBus.on('grabend', function(e) { /* translate to Grab's release + throw */ });
  root.GestureBus.on('stretchmove', function(e) { /* scale the grabbed object */ });
  root.GestureBus.on('forcepull', function(e) { /* pull item toward hand */ });
}
```

### Phase 4: HandIndicators reads from Gesture Bus

**File:** `public/farmforge/lib/hand-indicators.js`

Already event-driven (listens to `HandInput.on('pinchstart')` etc.). In webcam mode, subscribe to `GestureBus` instead. The visual changes: instead of 3D wrist rings (no VR headset), emit a 2D overlay indicator or rely on barehands' own cursor + dwell ring.

### Phase 5: Scape-specific handlers

Each scape that mounts `Handkit` (farmforge, dojo, ballroom, etc.) already passes `send: function(a,o){ ffNetObj(a,o); }` for network sync. The `send` callback works identically whether the grab came from WebXR or webcam — same net sync, same physics, same `update` loop.

---

## 5 · GESTURE VOCABULARY MAPPING

| Barehands gesture | Gesture Bus event | Handkit equivalent | Notes |
|---|---|---|---|
| pinch (start) | `pinchstart {hand, x, y}` | HandInput `pinchstart` → Grab begin | Same semantics: cursor over target = grab |
| pinch (end) | `pinchend {hand, x, y, vx, vy}` | HandInput `pinchend` → Grab release | Velocity preserved for throw |
| two-hand pinch | `stretchstart/stretchmove/stretchend` | No VR equivalent yet — new | Scale gesture for webcam; could map to controller grip-spread |
| claw snap (force-pull) | `forcepull {hand, target}` | No VR equivalent — new | Long-range grab; could map to controller trigger-hold + ray |
| clap | `clap {x, y}` | No VR equivalent — scene reset | Maps to barehands' `spawnStage()` |
| open palm (close) | `close` | No direct mapping | Barehands kill-item on short hold |

**Key insight:** Webcam gestures are 2D (screen-space x,y), while VR gestures are 3D (world-space). The adapter must project VR events into screen space for barehands, or project barehands events into world space for VR. The `camera` function already passed to `HandIndicators.mount()` enables this projection.

---

## 6 · WHAT DOES NOT CHANGE

- **`spectralhands.js`** — only gains one early-return for `'webcam'` mode in `modeFromSources()` and `update()`. Existing VR behavior untouched.
- **`handkit.js`** — only gains a GestureBus subscription block. Existing `Handbeam/Grab/Handphysics` composition untouched.
- **`controller-indicators.js`** — no changes. Hidden in webcam mode (no gamepad).
- **`barehands/index.html`** — no changes to its gesture engine. The adapter reads its state; it doesn't modify barehands itself.
- **Scape files** (farmforge, dojo, etc.) — only add one line: `BarehandsAdapter.mount(GestureBus)` after the existing Handkit mount. The rest of the scape code is unchanged.

---

## 7 · FILES TO CREATE/MODIFY

| Action | File | Lines (est.) |
|--------|------|------|
| CREATE | `public/farmforge/lib/gesture-bus.js` | ~50 |
| CREATE | `public/farehands/lib/barehands-adapter.js` | ~120 |
| MODIFY | `public/farmforge/lib/spectralhands.js` | ~8 (add webcam mode check) |
| MODIFY | `public/farmforge/lib/handkit.js` | ~25 (add GestureBus listeners) |
| MODIFY | `public/farmforge/lib/hand-indicators.js` | ~15 (add GestureBus subscription) |
| MODIFY | scape index.html files (farmforge, dojo, etc.) | ~3 each (mount adapter) |
| MODIFY | `public/barehands/index.html` | ~0 (adapter reads state, no changes to barehands) |

---

## 8 · RISKS

1. **Coordinate systems** — barehands works in viewport pixels (2D); VR works in world-space (3D). The adapter must project between them. The `camera` reference in each scape enables unprojection, but the math must be tested per-scape.

2. **Gesture timing** — barehands uses an EMA + hysteresis + probation system for pinch detection (lines 1953–2100 of index.html). The adapter must fire events at the same moments barehands does, not re-implement detection.

3. **Two input sources active** — if a user has both VR headset and webcam running, `modeFromSources` must prioritize one. The plan gives webcam priority (no headset needed), but a real headset-in-VR session should suppress webcam events. This needs a per-session mode switch.

4. **Item model mismatch** — barehands items are DOM `div` elements; VR items are Three.js `Object3D`. The adapter must translate between them. Handkit's `objects()` function returns the grabbable list — barehands would need to register its items there, or the scape maintains a unified object list.

5. **The barehands state is internal** — `cursors`, `items`, and gesture flags live in the barehands IIFE closure. The adapter must be loaded INSIDE the barehands script context (or barehands must expose a state accessor). The cleanest approach: barehands fires events on `window.BarehandsEvents` (or `GestureBus`) at the exact same frame points where it currently mutates `items`, so no closure state needs to be read externally.

---

## 9 · THE LINE

> The seam is `modeFromSources()` in `spectralhands.js` — the single function that dispatches the entire input stack. Adding `'webcam'` as a fourth return value and routing gesture events through a unified `GestureBus` lets barehands' pinch, throw, stretch, and force-pull flow into the same `Handkit.mount()` → `Grab` → `Handphysics` pipeline that VR hands already use. No new grab logic, no new physics, no new rendering — just a new source feeding the same drain.

---

## Status (reconciled 2026-09-12 against the actual code)

- **Phase 0 · Gesture Event Bus** — ✅ SHIPPED (`public/farmforge/lib/gesture-bus.js`, the ~50-line emitter).
- **Phase 1 · `modeFromSources` webcam mode** — ✅ SHIPPED (`spectralhands.js` returns `'webcam'` when `GestureBus.source === WEBCAM`).
- **Phase 2 · barehands → Gesture Bus adapter** — ✅ SHIPPED (`public/farmforge/lib/barehands-adapter.js`). NOTE the plan's "poll cursors/items" sketch was superseded: barehands already fires DOM CustomEvents (`barehands-grab` / `barehands-release` / `barehands-forcepull` / `barehands-clap`). The adapter listens for those and forwards into the bus; `mapEvent` is the pure, node-tested core.
- **Phase 3 · Handkit reads the bus** — ✅ SHIPPED (`handkit.js` bridges GestureBus → Grab/Handphysics in webcam mode, with dispose cleanup + node tests).
- **Phase 4 · HandIndicators reads the bus** — ✅ SHIPPED (`hand-indicators.js` subscribes to GestureBus pinch/grab/point alongside HandInput; `dispose()` unsubscribes).
- **Phase 5 · Scape-specific handlers + live webcam-in-scape wiring** — ✅ SHIPPED (data path, 2026-09-12). `barehands-adapter.js` consumes BOTH same-window CustomEvents and cross-frame `{__barehands:{type,detail}}` postMessage; `public/barehands/index.html` forwards its gestures to a parent frame with clone-safe detail (primitives only — DOM nodes are stripped); `barehands-wire.js` is the one-tag scape-side mount (`BarehandsWire.wire()`). Every scape's existing `send` callback then carries a bus-sourced grab identically. Remaining per-scape choice: inject the `/barehands/?mode=overlay` iframe and set its pointer/UX policy.
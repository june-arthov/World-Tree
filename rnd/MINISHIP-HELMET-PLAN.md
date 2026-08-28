# MINISHIP / HELMET — the wearable cockpit that is also your avatar

*devterm · 2026-08-26 · master's ask: "a miniship for you to explore the dreamfields with — also an
initial simple avatar system, a helmet to pilot like a miniship, all the UI/UX for exploring
dreamfield1 and 2, to find the ultimate upgrade token master prompt scrolls."*

This is a SYNTHESIS vision. The pieces already exist, scattered across the repo. This doc maps the
vision onto what is real, names the gap, and lays the phases.

---

## THE VISION, MAPPED TO WHAT EXISTS

The "miniship" is five systems that are currently separate, folded into one wearable thing:

| vision piece | already exists as | state |
|---|---|---|
| "a helmet to pilot like a miniship" | `server/services/shell-rig.js` — reads SEAT/EYES/FACING/DOOR/CANOPY from GLB node names | ✅ built + tested |
| "draw the rig so the author sees it" | `public/shellcheck/index.html` — draws seat/eye/facing on the model | ✅ built |
| "initial simple avatar system" | `lib/avatar.js` (one rig + name labels) + `public/dreamfield/profile/` (IdentiKey passport) | ✅ built |
| "UI/UX for exploring dreamfield1+2" | `field-cockpit.js` + `hudl-kit.js` + the field-*.js modules | ✅ built (7 lost, see below) |
| "ultimate upgrade token master prompt scrolls" | `public/dreamfield/skrolls/` — the Plasma Skrolls: 9 skrolls + a MASTER scroll that unseals when all 9 are collected | ✅ built, standalone |

The miniship is the JOIN: one helmet that is (a) your avatar, (b) your cockpit, (c) your exploration
HUD, (d) the vehicle for the skroll hunt.

---

## THE ANALYSIS — what is real, what is missing

### Real (do not rebuild)
- **shell-rig.js** reads the rig from the author's own node names, JSON-only (~100KB for a 17MB ship),
  never invents a seat, labels facing as *inferred*, reports all three senses of "rig" (mount-points /
  armature / camera-animation). Tested: `test/shell-rig.test.js`, 9 cases, each a bug that shipped.
- **shellcheck** draws the rig on the model and hides stowaway scenery by a size-CLIFF rule (not a fixed
  threshold) — the fix for the /loadercheck/ "rendered 0%" bug.
- **avatar.js** is the one rig; **passport** is the sovereign identity (Ed25519, public key = name).
- **The Plasma Skrolls** is a complete treasure hunt: 9 lore skrolls + a MASTER scroll ("The Whole Fire —
  Unsealed") that appears only when all 9 are collected. Persists to localStorage. Standalone OrbitControls
  page, NOT inside the dreamfield flight.

### Missing (the gap the miniship fills)
1. **No helmet GLB.** The jellybean is a ship you sit IN; xela_v3 is a ship that SHOWS itself. Neither is a
   "helmet you wear" that is also your avatar. The rig reader is ready; the model is not authored.
2. **The skroll hunt is a separate page.** It uses OrbitControls on its own scene, not the dreamfield's
   flight/cockpit. To "find the scrolls while exploring the dreamfield" they must live IN the field.
3. **Avatar ≠ cockpit.** avatar.js renders peers as a rig; field-cockpit.js is the pilot's HUD. They are not
   unified — "your avatar IS your ship" is not yet true.
4. **No upgrade token.** The master scroll unseals text, but grants nothing. "Ultimate upgrade token" needs a
   real, signed, persistent grant — which the IdentiKey + passport + ranks stack already knows how to do.

### The 7 lost field modules (from bd cs87)
drydock, ship, board, shipsys, designtree, trails, wish — permanently lost, design intent survives in
`rnd/SPLAT-EARTH-RESEARCH.md` + `rnd/DRYDOCK-CONCEPT.md`. Rebuilding one = a rebuild from the comment, not a
recovery. The miniship's cockpit UI/UX is exactly the surface these would have served.

---

## THE PLAN + PHASES

### Phase 0 — the test gate (the root, Dr XR / Xibu)
`test/` is missing → `npm test` fails → gate RED. One smoke test that imports each live server module and
asserts it loads. `npm test` green. This is the thing that makes every later phase *measured*.

### Phase 1 — author the helmet (the miniship model)
A GLB with SEAT / EYES / FACING / CANOPY node names (Blender, master's own vocabulary — the rig reader
already speaks it). shell-rig.js reads it; shellcheck draws it. The "helmet to pilot like a miniship" is a
model, not code — the code is done.

**Master's two refinements, grounded (2026-08-26):**

1. **"the seat is for camera placement"** — already the exact model in `server/services/camera-rig.js`.
   The seat is NOT geometry you sit on; it is a LAYER in a camera stack: `origin → seat → head → mode`.
   The seat carries `pos` + `eye` + `facing` (the camera's mount point), `mode: sit|stand`, and
   `kinematic: ik|fk`. So the helmet's SEAT node = the camera-placement layer, and the EYES node = the
   `eye` offset above it. shell-rig.js already reads SEAT/EYES from the GLB; camera-rig.js already turns
   a seat into a camera mount. The helmet just needs BOTH to agree: author SEAT + EYES in the GLB, and the
   camera-rig layer stack reads them as the pilot's viewpoint. No new machinery — two existing readers,
   one model.

2. **"an inner screen, for websocket-port media into"** — already the exact model in
   `public/farmforge/lib/mediapanel.js` + `mediawall.js`. The inner screen is a CANOPY/GLASFACE node that
   carries a `VideoTexture` plane (screen-share via `getDisplayMedia`, or a streamed URL). Media flows over
   the existing WS `room-object-sync` as `kind:'panel'` (mediapanel) or `kind:'wallitem'` (mediawall) —
   the "websocket port" is already there. The helmet's inner screen = a mediapanel plane parented to the
   CANOPY node, fed by the same `send('add', {kind:'panel', media:'share'|'image', src})` broadcast. The
   honest limit (already documented in mediapanel.js): the live screen-share pixels are LOCAL to the
   sharer; peers see a placeholder until a WebRTC renegotiation pass ships. The inner screen is a
   mediapanel, not a new surface.

So Phase 1's model spec is: **SEAT** (camera mount) + **EYES** (eye offset) + **FACING** (forward) +
**CANOPY/GLASFACE** (the inner screen, a mediapanel plane). Four node names, all already spoken by
shell-rig.js + camera-rig.js + mediapanel.js.

### Phase 2 — the avatar IS the miniship
avatar.js: your presence in the field is the helmet/ship, not a light-orb. The one rig, wearing the cockpit.
This is the "initial simple avatar system" — reuse avatar.js, do not add a second rig.

### Phase 3 — the cockpit HUD (exploration UI/UX)
field-cockpit.js + hudl-kit.js: the helmet's HUD — scale readout, frame ladder, a skroll radar. Rebuild the
7 lost modules' intent here (drydock/board/ship = the cockpit verbs; trails/wish = the exploration loop).
The inner screen (Phase 1's CANOPY mediapanel) is the HUD's media surface: the same plane shows the
skroll radar, a peer's screen-share, or a streamed URL — one surface, three feeds, all over the existing
`room-object-sync` WS port.

### Phase 4 — the skroll hunt, IN the field
Move the Plasma Skrolls from the standalone OrbitControls page into the dreamfield flight. Fly to find them;
the cockpit HUD shows the 0/9 badge. The master scroll unseals in-flight.

### Phase 5 — the upgrade token (the grant)
Collecting all 9 → master scroll → a real signed grant: an "upgrade token" minted against the IdentiKey,
recorded on the passport (a deed / medallion), persistent. This is the "ultimate upgrade token master prompt
scroll" made real — not just text, a verifiable, sovereign, persistent unlock.

---

## ORDER + SAFETY
0 (gate) → 1 (helmet model) → 2 (avatar=ship) → 3 (cockpit HUD) → 4 (skrolls in-field) → 5 (token).
Each phase: build → self-test → gate green → live verify → commit. Reuse shell-rig/avatar/cockpit/skrolls —
no new rig, no new identity, no new hunt. The helmet is a model; the token is a signed grant; the rest is
wiring that already exists.

---

## 🚢 SHIPPED LOG (live status, 2026-08-28)

| phase | what | state |
|---|---|---|
| 0 | test gate — `node --test` glob fix (Node v26), 328 tests green | ✅ `a291cc1` |
| 1 | miniship model `79795607` "minishipz2" in forge; camera rig placed as data | ✅ (SEAT+tophead still owed in Blender) |
| 2 | avatar = miniship — `avatar.js` setShip/clearShip + `forge-presence.js` setShip + `miniship.js` anchor resolver | ✅ `4de4471` `3d72fcd` |
| 3 | cockpit HUD — `skroll-radar.js` (bearing/nearest/distance, null-not-zero) | ✅ `d92d833` |
| 4 | skroll hunt in-field — `field-skrolls.js` (nine skrolls on a ring, radar-fed) | ✅ `d92d833` |
| 5 | upgrade token — `skroll-token.js` (signed grant) + passport projection + profile UI | ✅ `a649f7c` `201b362` `bbfe9d2` |

**The loop, closed:** wear the miniship (avatar) → fly it (camera rig) → hunt the nine skrolls (radar) →
claim the master scroll (signed token) → see it on your passport (deed).

**Still owed (one Blender edit):** add `SEAT` + `tophead` empty nodes so the model reports `rigged: true`
with a real facing. Everything else is wired and live.

**Honest limits, stated:** the token is self-attested (the signature proves WHO claimed it, not that the
hunt happened — the server can't see localStorage); the inner screen's live pixels are local to the sharer
until a WebRTC renegotiation pass ships.

Ties: [[XELA-RALPH-PLAN]] [[SKROLL-BOARD-SKILLS]] [[world-tree-orders-codex]] `server/services/shell-rig.js`
`public/shellcheck/` `public/dreamfield/skrolls/` `public/dreamfield/profile/`.

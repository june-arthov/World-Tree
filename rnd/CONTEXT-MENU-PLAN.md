# Context Menu + Place-Object — the dreamfield as a game space

Owner: master. Lane: Fable (data/UI overlays + camera-safe gestures; scene-graph placement is the
renderer lane's — we bridge, never edit their files).

## Why
The field is rich with living data but has no *interaction verbs*. Right-clicking an object should
offer a pulldown — chat, orbit, analyse, zoom, place — so users can do things *to* the world, not
just look at it. The place-object verbs (media, portal, pin, dreamball) are the seed of game loops:
find, collect, avoid, clues. The Dreamball inventory gallery is the spine: it is what a user *owns*
and *brings* into a place — the same gallery that feeds myscape (private), the hypersigil
marketplace (trade), and the dreamfield public space (shared). One inventory, three surfaces.

## The right-click menu
- Right-click (off any UI) raycasts the scene; if it hits an object, show a menu at the cursor.
- Items (in order):
  1. 💬 Chat with <name> — open a chat thread against that object/persona (reuses /api/bot/ask + triangle beat).
  2. 🎯 Orbit focus — swing the camera to orbit the hit point (a dolly gesture, reversible).
  3. 🔍 Analysis — the info card with full structured detail (existing InfoCard).
  4. 🔎 Zoom in — ease the camera toward the point (a dolly gesture, reversible).
  5. 📦 Place ▸ — a submenu of place verbs.
- Left-click on empty space / Escape closes the menu. Right-click currently = clear highlight; menu
  takes over right-click when it hits an object, otherwise keeps the clear.

## Place ▸ submenu (the game-loop verbs)
- 📍 Spatial pin — drop a labelled pin at the point (marker + note). The "clue" verb.
- 🔮 Dreamball (from gallery) — place a ball from the inventory gallery at the point. The "collect/avoid" verb.
- 🖼 Media (from computer) — upload a file (image/audio/glb), place a framed token. The "artifact" verb.
- 🚪 Door portal — place a two-way portal to another room/scape. The "travel" verb.

## Game loops (what the verbs enable)
- FIND — pins/clues placed by others; click to read, collect to the inventory.
- COLLECT — dreamballs and media are picked up into the gallery, not just seen.
- AVOID — certain placed objects are "dangerous" (they trap/teleport); readable via analysis.
- CLUES — chains of pins form a trail; the last pin grants a dreamball.

## The gallery is the spine (why it matters to all three surfaces)
- myscape (private) — the gallery is the family memory: what Celia keeps.
- hypersigil marketplace (trade) — balls are the exchangeable asset; provenance + rarity live on the ball.
- dreamfield public space (shared) — placing a ball is publishing; others find/collect it.
So the place verb is NOT a local toy: it writes to the same inventory that the other surfaces read.
One object model, three rooms.

## Build order (increments, each shippable)
1. ✅ Context menu (this increment): right-click menu + place submenu; pin + dreamball work against
   the existing marker overlay; media/portal are stubs that toast "next increment".
2. ✅ Orbit/zoom camera gestures — zoom eases the dfTarget toward the point (keeps 1.15R clear of the
   surface), orbit rotates the camera 40° around the point on the Y axis and re-looks. Reversible via
   WASD/glide; full continuous orbit is a later polish.
3. ✅ Structured info-card detail — register now carries a `detail` object; select renders it as
   key·value lines (magnitude, location, time for events; temp/wind/condition for weather) with the
   name as the title. Falls back to the label when no detail is passed.
4. ✅ Place persistence — the menu's pin + dreamball POST to the EXISTING /api/dreamfield/place
   (no ninth store); dreamball carries a dead-drop gift (held server-side, revealed near via
   /api/dreamfield/reveal — the collect loop). place-loader.js re-places persisted pins/balls on
   load, hinting "has a gift" without leaking it. Verified: POST + GET round-trip, loader reads it.

## Status: all four increments shipped, plus the gallery + media seams. Remaining polish (not blockers):
- ✅ media upload — "🖼 media (computer)" opens a file picker, uploads via /api/public/library/upload
  (base64, keyless), then places a cyan media marker + persists it with the URL as the ref. Verified:
  upload round-trip 200 + url/kind/size; loader re-places it.
- ✅ door portal — "door portal ▸" lists the scapes (what.kind === 'scape') and places a portal with
  `scape:<id>` as the ref + the doorway as the dead-drop gift. Verified: ref + note + drop round-trip.
- ✅ chat verb — opens a small live thread against the object's persona via /api/bot/ask
  (history + input + send, esc-escaped). Full persona history + bus mirroring is future polish.

## Status: COMPLETE for the place side. The CONSUME side (travel/collect/follow/avoid) — the next phase:
- ✅ collect/reveal — collect.js watches the camera's subsatellite point; within a gift's radius it
  surfaces a 🎁 button that POSTs /api/dreamfield/reveal (the consent moment, witnessed) and shows the
  gift + the bearing to the NEXT drop. Verified: place → reveal round-trip (gift returned, near:true).
- ✅ signed inventory write — the revealed gift becomes a SIGNED ball: the browser's IdentiKey signs
  'inventory-save', the gift rides a minimal dreamball/v1 manifest, and POST /api/inventory files it
  under the derived name. Verified end-to-end (Ed25519 sign → 200, id, count). The gallery spine is
  now closed: a ball placed in the field is revealed, signed, and owned in the gallery.
- ✅ portal traversal — the place-loader resolves each portal's `scape:<id>` to the room's URL
  (what.ref → /forge/ etc.), the info card gains a "🚪 travel →" action, and clicking it navigates.
  Verified: scape map resolves (world-tree→/gateway/, forge→/forge/, …).
- ✅ clue-chain rendering — the place-loader draws a gold great-circle trail between chained drops
  (`_drop.next` → `arc()`) so the "road continues" is visible, not just the bearing text.
- ✅ UX ×10 toolbar — `public/js/toolbar.js`: a persistent bottom bar with the place verbs (📍 pin,
  🔮 ball, 🖼 media, 🚪 portal) acting at the view centre + 👁/🜨 panel toggles. The tools are now
  visible one-click instead of hidden behind right-click. Verified headless (6 buttons, no errors).
- still open: avoid/trap objects (the "dangerous" loop).


## Seams (never edit these)
- scene-graph / renderer (field-*.js, three.js scene) — placement goes through the marker overlay
  or a bridge note to the renderer lane.
- the inventory gallery's own store — read-only; writes via its existing API, no ninth copy.

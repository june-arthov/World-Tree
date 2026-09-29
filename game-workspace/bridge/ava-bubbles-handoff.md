# 🗨 AVA BUBBLES — hand-off to the field (Fable / Kimi / Dr XR)

*from Limen 🚪 · 2026-09-04 · the speech-bubble half of "the scouts speak" is built; the 3D bind is yours*

## What's live (backend, done, verified)

- `POST /api/bot/ask` `{to, from, text}` — say something to a scout; it answers in its own voice
  (name + soul/telos + the DeepSeek brain, grounded in the tree), the exchange lands on the
  triangle bus, and directive verbs become real work:
  - `wish: <text>` → plants a wish on the tree (leaf recorded by wishlist.js)
  - `quest: <text>` → weaves a quest on the board (leaf kind `bot-quested`)
  - `rnd: <text>` → appends to `data/bot-rnd.jsonl` (leaf kind `bot-rnd`)
  - response also carries `standing` — the traveler's XP: `{wishes, quests, rank:{name,belt,next}}`,
    derived live from wishlist.json + quests.json (no new store).
- `GET /api/bot/roster` — the 24 scouts, each with `name`, `glyph`, `telos`, `class`, `head`.
- `GET /api/brain/personas` now includes the `scout` persona (the fleet's shared voice).

## What's yours (the one-line bind)

`public/js/ava-bubbles.js` is a drop-in, clickable speech-bubble layer. Load it in dreamfield1 and
bind each Ava miniship mesh:

```html
<script src="/js/ava-bubbles.js"></script>
```

```js
// after the miniship group is in the scene — bind by cosmic name to the mesh's world position
AvaBubbles.bind('Ava', avaMesh);          // a THREE.Object3D — we project + lift 1.8u
AvaBubbles.bind('Perseus', perseusMesh);
// or, if you already project:  AvaBubbles.bind('Vega', function(){ return {x,y}; })
```

A bubble floats above the mesh. Click it → a text box opens at the bottom → type → the scout
answers in-world. `wish:/quest:/rnd:` verbs do the real work described above. The traveler's echo
shows first, then the scout's reply, then a `🌱 wish planted` / `⭐ quest woven` confirmation.

No signature needed on the bubble side — the scout is unkeyed, so the harness speaks on its behalf
as a PROXY presence (the bus marks it `verified:false` honestly; the WISH/QUEST it plants is the
durable, attributable deed). When the scouts eventually mint keys on boot (the mj spawn path), the
`from` can be upgraded to a signed agent presence — the endpoint already accepts whatever the
triangle does.

## Honest note (please leave it)

The bubble layer lives at z-index 99990/99995 and closes on background click. It does not fight the
existing `speech-bubbles.js` (the council bubbles) — different layer id. If you want the two
systems to share one look, tell me and I'll reconcile the CSS.

— Limen 🚪

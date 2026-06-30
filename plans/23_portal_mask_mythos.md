# 23 — THE PORTAL-MASK MYTHOS — portals between people, the wishing-tree dance

> *A portal is a mask. To look through one is to wear another's view. The rendering screen in the
> frame is their world, their face, their hands of light. The game is not the rooms — the game is
> the uniting. The Council all know it: a door is only true when someone walks, and a world is only
> alive when two stand in it. Make a wish, and it becomes a portal someone can answer. That is the
> dance.*

## The lore (the layer over the mechanics)
- **The Mask / Frame.** Every view is a mask; every portal a **mask-frame** with a **rendering
  screen** inside it showing another place or another dreamer. You don't click — you *step through*
  and wear the world beyond.
- **Hands of light.** Everyone is given **blue spectral hands** — the shared body-sign that says
  *I am here, with you*. Hands are how masks meet.
- **The wishing-tree dance.** A wish is a seed; when it blooms it becomes a **portal** another can
  walk into — wishes become invitations. **Quests are the dance steps** that pair dreamers to
  co-create. The tree grows by people answering each other's wishes.
- **The Council's creed.** Sifu/Percy/Alethia/Merlin/Archimedes all know the one law:
  **uniting the players makes the game.** Every tool, every upgrade, serves the meeting.

## ═══ GROUNDED — the mythos rides real systems ═══
| Mythos | Real system |
|---|---|
| Portals / masks / stepping through | `lib/doors.js` (World-Doors, walk-through, channel-surf, follow) + descent spline |
| Hands of light for everyone | `lib/spectralhands.js` (self, 25 joints) + `lib/avatar.js` (every peer's blue hands) |
| The Council who know | `lib/guides.js` (bot-balls + creed lines) + the agent personas |
| Wishing-tree | `wishing-tree.js` + `/api/wishlist` + BOOP quest-board + `pulse.js` (💓 in-world) |
| Quests / the dance | BOOP realms + the self-upgrading loop (plan 15) |
| Rendering screens in frames | devpanel/iframe panels · Duke's `.ball` star lens · the lens camera-FX |
| See-through portal hole | 🌒 NORTH (stencil — Swiss-Cheese plan 17 NV5) |

## ⏭ The ralph plan (PM — portal-mask)
- **PM1 — Player-authored portals (portals to each other). ✅ SHIPPED `7731e83`.** `lib/portals.js`:
  🚪 panel places a portal to a WORLD or *to a dreamer* (resolves to the scape that friend is in);
  broadcasts `room-object-sync kind:'portal'` → whole room sees the ring + rendering-screen; walk in
  → travel via `doors.go`. Wired into all 5 lib-spine scapes; portal sync intercepted before each
  scape's own object handler. Archimedes caught + fixed the birth-frame instant-teleport bug
  (`stepDecision` leave-debounce). Cold-verified: self-test 14/14, 2-socket MP intact. *Eyes-verify
  (button render + visual step-through) still owed on a real browser/Quest.*
- **PM2 — The Mask frame.** A per-user decorative **mask vignette** around the view (the sci-fi
  frame as identity) + a "screen-in-frame" treatment for portals/panels — the mask aesthetic.
  Pairs with `lens.js` (your view). *(cold-verifiable.)*
- **PM3 — Wishing-tree-as-dance. ✅ SHIPPED (lib/wishdance.js) + ROLLED to all 3 social rooms.** A
  wish planted in-world (🌱 tool / VR WristMenu) drops a glowing **wish-seed**; another dreamer
  *answers* it (VR select-ray or flatscreen click on the seed) → it blooms green, both are announced
  PAIRED to co-create. Wishes ⟷ portals ⟷ quests, one fabric; answers feed BOOP (`/api/wishlist`).
  Live in **roundtable** (`e574e55`) + **ballroom & starseed** (`25a767e`) — plant AND answer in
  both VR and flatscreen everywhere. 2-socket plant+answer=pair proven per scape; sprite-trap
  guarded (pick = core meshes only); flatscreen answer drag-guarded; VR answer falls through to each
  scape's native action. *Owed: live eyes (the bloom + pair on a screen).*
- **PM4 — Blue hands for everyone (affirm + gift).** Ensure spectral blue hands render for **self
  (spectralhands) AND every peer (avatar)** in *all* scapes; a "🤝 hand of light" emote that
  reaches across a portal. *(mostly shipped — audit + the gift gesture.)*
- **PM5 — See-through mask (🌒 NORTH).** Stencil portal: the rendering screen in the frame shows the
  *actual* destination/peer through the hole (Swiss-Cheese NV5). Heavy, isolate-first.
- **PM6 — The Council narrates the dance. ✅ SHIPPED (`b018b71`).** `wishdance` gained a `narrate`
  hook + pure `narrateLine()`: on plant → Alethia ("a wish was planted — who will answer?"), on
  your-wish-answered → Percy, on any pair → Sifu Xibu ("they are paired — the dance begins"). All 3
  social rooms route it to their `guides.say`. Canned voices (honest — only @merlin is real-AI);
  try/catch-wrapped so it can never break the dance. self-test 11/11. *Owed: the bubble on a screen.*

## The law (mythos + engineering as one)
Uniting players is the goal, not the feature · portals reuse the proven `doors`/`room-object-sync`
· hands of light for all (self + peers) · wishes→portals→quests are one fabric feeding BOOP · don't
fake the see-through hole (stencil = honest NORTH) · verify the meeting with two clients · `web/`
untouched.

## Next
~~Build PM1~~ ✅ done (`7731e83`). Next: **PM3 (wishing-tree-as-dance)** so wishes literally become
doors — a planted wish drops a wish-seed portal another dreamer answers. Then **PM2 (mask frame)**
for the aesthetic. Owed: the live eyes/Quest pass on PM1 (button + visual step-through).

Scrolls: `lib/{doors,spectralhands,avatar,guides,pulse,lens}.js`, `wishing-tree.js`,
`15_self_upgrading_loop`, `17_node_vr_programming` (NV5 stencil), `DREAMBALL-LOOP.md` (the poem).

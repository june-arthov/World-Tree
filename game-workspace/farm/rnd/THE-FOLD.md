# THE FOLD — one cloth: blocks · .ball souls · sigils/GIS · channels · connectome

Mark chose all four threads (2026-06-26). The fold-law: **everything is a Block in one scene
tree; every new thread reuses a proven channel or it's NORTH.** This unifies BLOCK-SYSTEM-RND
+ the .ball object format + sigils/GIS + the radio-channel/POEM-connectome into ONE model.

Tags: **[BUILT]** verified · **[WIRE]** buildable on proven ground · **[NORTH]** roadmap ·
**[DUKE]** gated on Captain Duke's key/encoder layer.

## The one model
Every entity in the field is a **Block**:
```
Block { id, type, parent, transform{pos,rot,scale}, props, owner, ball? }
  type: folder | primitive | media | pin | portal | sigil | gis-layer | avatar
  owner: Identikey id        (whose it is — [DUKE])
  ball:  optional signed .ball payload (look/feel/act/memory)  ([WIRE read] / [NORTH write])
```
Folders are Blocks that hold Blocks → the **parenting/folder system**. The scene = one Block
tree. **Edit ⟷ Explore is a toggle on this one tree**, not a separate app.

## Thread 1 — Block system → live /farm  [WIRE]
The block tree IS the field's scene: geo-ground, lattice, pins, peers, and new blocks are all
entries. Edit mode reveals handles; explore mode hides them. Sync via the verified
`room-object-claim/sync/release`; save via a composition JSON. (= BLOCK-SYSTEM-RND P1–P5.)

## Thread 2 — Duke's .ball as the object soul  [WIRE read · NORTH write · DUKE]
A Block can carry a **signed `.ball`** (avatar/look/feel/act/memory slots, Ed25519 + ML-DSA-87).
- **[WIRE now]** `dreamball-loader.js` (already dropped in `public/vendor/`) **parses + verifies**
  .ball → so we can *load, verify, and render* signed objects as blocks today (e.g. the "Merlin"
  sample.ball). Ownership/identity reads from the .ball.
- **[NORTH / DUKE]** *Creating/saving* a .ball from the browser needs the Zig envelope **encoder**
  (the loader notes nested slots round-trip as `__cborTag` until it lands). Until then, blocks
  save as plain composition JSON; .ball is the **import + identity** layer, not yet the save format.
- **The fold:** a block's `owner` = Identikey; rich blocks ARE .ball objects. Coordinate with Duke
  for the encoder + key layer — don't reinvent his crypto.

## Thread 3 — Sigils & GIS as blocks  [WIRE]
- A **hyper-sigil** (from /sigil) becomes a block: its glyph + mythos + media-set, placeable as a
  project emblem / portal anchor in the field.
- The **GIS layers** (watershed 🌊 · creeks 🏞 · soil 🟫 · sections 📐 · aerial 🛰) become
  **folder-blocks** you toggle, parent, arrange, and save into a composition — the real land as
  composable layers. (Rides the endpoints already serving them.)

## Thread 4 — Radio-channel surf + POEM connectome  [WIRE / NORTH]
- **A saved composition = a channel.** The **radio tuner** surfs between dream-field channels
  (each scape/composition on the shared WS room, gated by `animState`); see who's on each, hop in.
  "Surf the dream fields." [WIRE — reuses per-scape presence.]
- **The POEM connectome** (walkable memory graph, `poem-connectome/build.js`, 🏺 portal in /egg)
  becomes the **memory layer**: blocks + compositions link as nodes; the connectome is the map of
  *what the tribe has built and remembers*. Blocks ⟷ memory nodes ⟷ channels. [WIRE link / NORTH
  full graph-edit.]

## Hand-teleport, woven (the tunnels)
A **portal block** placed in a composition is a tunnel: point with the blue-spectral hand →
trigger → teleport (in-field) or **bridge to that block's target channel**. Doors, portals,
teleport, and the block system are the same verb. (= BLOCK-SYSTEM P8 + NAV-UX P1.)

## The loop (compass + reward)
POEM = compass · BOOP = pulse. A placed block can become a wish; a saved composition a quest;
each verified fold-phase = a harvested BOOP quest = the next reward. The world curates itself.

## Honest dependency map
- **[BUILT]** presence · voice · hands · room-object WS verbs · GIS endpoints · /sigil · WorldCamera.
- **[WIRE]** block tree, edit/explore, MP-sync, composition save, sigil/GIS-as-blocks, channel surf,
  portal blocks, .ball *read/verify/render*, connectome *links*.
- **[NORTH / DUKE]** .ball *browser-write* (Zig encoder), Identikey ownership, full connectome edit,
  timeline/keyframes.
- **Lesson held:** verify MP-sync with two real clients; match server WS field names (the 2026-06-26
  fix); don't reinvent Duke's crypto — fold to it.

See BLOCK-SYSTEM-RND.md, NAV-UX-PLAN.md, [[farmforge-mp-verified]], [[captain-duke]],
[[hypersigil-forge]], [[poem-connectome]], [[world-doors-unification]], [[boop-wish-curator]].

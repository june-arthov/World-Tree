# 18 — /ballroomdevterm — the dev-cockpit scape (devterm + nodes + MP composition)

Unite the **devterm console** (as an in-scene panel) with **node-like tools** and **multiplayer
composition** — *program the world from inside the world*. The first home for node-VR programming
(plan 17 NV1) born on our proven spine, with the live dev terminal a glance away.

## ═══ GROUNDED ═══
- **Spine (reuse):** net · avatar · scapecheck · chat · touch · verify · invite · doors · chime ·
  dashboard — born MP/voice/hands/roster from birth (the consolidation discipline).
- **Devterm in-scene:** the dashboard already iframes `/devterm/` (SSH Console tab) → iframing is
  allowed. We embed it as a toggleable panel (🖥) — the real console, auth-gated as always.
- **Nodes (NV1):** light custom node graph on r128 vanilla (no Rete/TS fork) — 3D node boxes +
  typed ports + bezier wires, tap-to-spawn, tap-tap-to-connect. Safe verbs only, never eval.
- **MP composition:** the proven `room-object-sync` (`kind:'node'|'wire'`) — co-build the graph.

## ⏭ The ralph plan (BDV)
- **BDV1 — Scape + devterm panel.** New `/ballroomdevterm` on the spine; a control-room
  environment; 🖥 toggles the `/devterm/` iframe panel (lazy-loaded). *(cold: parse + serve + iframe.)*
- **BDV2 — Node spike (NV1).** 🧩 spawns a node (box + in/out ports, Swiss-Cheese color map);
  tap a node → select; tap another → bezier wire. Pure graph-model self-test. *(cold-verifiable.)*
- **BDV3 — MP composition.** Broadcast node/wire add via `room-object-sync`; peers rebuild
  scape-tagged. Co-program the graph. *(2-client harness, like blocks.)*
- **BDV4 — Safe action verbs (NV3 fold).** Wish / Portal / Block / Navigate nodes — declarative,
  sandboxed; the **Wish node posts to `/api/wishlist`** (the wishing-tree authoring surface).
- **BDV5 — Bridge nodes ↔ devterm (🌒).** `postMessage` between the scene and the iframe: a node
  can drop a wish/command into the terminal, or read the 💓 heartbeat. Cross-frame, careful, NORTH.

## 🔒 Safety
Nodes = a fixed safe verb set (place/post-wish/navigate/toggle), **never `eval`**. The devterm
iframe IS the real root console — it keeps its own basic-auth; we only embed it, never proxy or
weaken it. Don't touch `web/`.

## Next
Build BDV1+BDV2+BDV3 now (scape + iframe + node spike + MP). BDV4/BDV5 fold the wishing-tree +
heartbeat once the graph is proven with two clients.

Scrolls: `17_node_vr_programming`, `rnd/VR-SWISS-CHEESE-PROTOCOL.md`, `lib/{net,doors,edit}.js`,
`devterm-mobile.js`, `15_self_upgrading_loop`.

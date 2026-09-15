# SCENE-PACKAGE-RND — the living folder: scenes + personas + memories as portable WebXR packages

Mark's vision, 2026-06-26. A folder is not back-end data — it **nests the form of a 3JS scenery**,
its **personas**, and its **memories**, as one portable unit (the glTF/Khronos idea: a scene-package
that can itself become an app/site). Universal, open-XR, multiplayer-consistent, URL-addressable,
gated. This is the **home folder system** of the Dream Field.

Tags: **[BUILT]** verified · **[WIRE]** buildable on proven ground · **[NORTH]** roadmap ·
**[DUKE]** gated on Captain Duke's key/Identikey layer.

## The unit: a Scene Package (the living folder)
```
ScenePackage {
  id, name, channel, url,                 // addressable: a URL + a presence channel
  scene:    blockTree | glTF/GLB,         // the 3JS scenery (THE-FOLD's block tree, or imported GLB)
  personas: [ .ball | agent-def ],        // who lives here (Percy/Sifu/.ball avatars) — [DUKE for signed]
  memories: [ poem-node-ref ],            // what's remembered here (POEM connectome nodes)
  children: [ ScenePackage ],             // folders nest packages → recursive worlds
  access:   { public | gate(sign-up) },   // sign / sign-up gates per package — [DUKE]
  history:  [ timeSignature ],            // changes don't destroy — they stamp a time-signature
}
```
A folder = a ScenePackage. Open it → you're *in* its scene, among its personas, with its memories,
on its channel. Nest folders → portal between worlds. **glTF/GLB is the interchange skin for the
`scene` part** (import a GLB as blocks; export a composition as a GLB others can open anywhere).

## Phases — foundations up
- **F0 [BUILT]** the ground: presence · spatial voice · blue hands · block system P1 · WorldCamera ·
  per-scape presence channels · https (the "SSL" — already TLS) · GLB uploads (assetUrl records).
- **F1 [WIRE] Package schema + project home** — define ScenePackage JSON + the home folder layout
  (below). A composition (BLOCK-SYSTEM P4) becomes a package's `scene`.
- **F2 [WIRE] glTF/GLB import-export** — Three GLTFLoader/Exporter: import a GLB → blocks in the
  tree; export the block tree → a GLB scene-package. The "encapsulation" made real + portable.
- **F3 [WIRE] Folder-as-scene nesting + portal** — a folder/package is a block you portal into
  (hand-teleport, THE-FOLD P8); children render as sub-worlds. One graph, many surfaces.
- **F4 [WIRE] MP consistency + time-signatures** — objects sync over `room-object-claim/sync/release`
  (verified verbs); a change appends a **time-signature** to `history` (the object's prior state
  remains, versioned) rather than overwriting — so the scene has a timeline, not just a present.
- **F5 [WIRE] Channels + URL addressing** — each package = a presence channel (radio-surf) + a URL
  (`/farm?pkg=<id>` or `/pkg/<id>`); hop between worlds by channel or link.
- **F6 [DUKE] Access gates** — sign / sign-up gates per package via Identikey (Duke's key layer);
  `access: gate` → who may enter/edit. SSL is the transport (have it); identity is Duke's.
- **F7 [NORTH] Universal portal container** — the generic WebXR loader: hand it ANY ScenePackage
  (local, GLB, or remote URL) and it opens as a walkable, multiplayer, import/export-capable world —
  "a website that is a place." The Dream Field becomes a browser of worlds.

## Personas & memories (why folders are alive)
- **Personas** ride the package: agents (Percy/Sifu/Dr XR) or signed **.ball** avatars (THE-FOLD
  thread 2). Open a folder → its personas are *there*. [DUKE for signed .ball identity.]
- **Memories** ride the package: POEM connectome nodes attached to the folder — the place remembers
  what was built/said/wished here. Blocks ⟷ memory nodes ⟷ channels (THE-FOLD thread 4).

## The Dream Field HOME folder system (encapsulation)
```
game-workspace/farmforge/                 ← the project HOME
  packages/<id>/                          ← a Scene Package (a living folder)
    package.json                          (schema above: scene, personas, memories, children, access, history)
    scene.glb        | scene.blocks.json   (the 3JS scenery — GLB or block tree)
    personas/                             (.ball / agent defs)
    memories/                             (poem-node refs)
    children/<id>/ …                      (nested packages → nested worlds)
    history/<timesig>.json                (time-signatures — prior states kept)
  compositions/  (BLOCK-SYSTEM saves)  ·  sigils/  ·  tiles/  ·  farm-data/water/soil/…
```
Every endpoint stays `/api/public/*`; a package is served read-only + saved like compositions.

## The fold-law (held)
Reuse a proven channel or it's NORTH. Scene→block tree/GLB. Sync→room-object verbs. Channel→per-
scape presence. Identity→Duke (don't reinvent his crypto). Change→time-signature (never destroy).
Verify MP with two real clients (the 2026-06-26 lesson).

See THE-FOLD.md, BLOCK-SYSTEM-RND.md, NAV-UX-PLAN.md, [[noda-integration]] (one-graph-many-surfaces),
[[poem-connectome]], [[captain-duke]], [[farmforge-mp-verified]], [[hypersigil-forge]].

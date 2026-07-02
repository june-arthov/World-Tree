# THE WEAVE — classifications of frame · scape · UI · realtime · mythos

> Mark (2026-07-02): *"define classifications between the frame and the scapes, how they blend with
> UI and realtime multiplayer, give us an awesome fun UX… we need a glue to bond a social circuitry
> in skills, time, attention, ideas and dreams… weave the mythos and fables into the tapestry of
> discovery and put buttons on it."*
> This codex names the layers we already build in, so every new thing knows where it lives.
> Xibudojo = the training ground; the collaboration IS the game.

---

## The seven layers (bottom → top)

| # | Layer | What it is | Lives in | Examples |
|---|---|---|---|---|
| L0 | **GROUND** | the server: services, WS hub, persistence, the auth boundary | `server/**` | rooms, wishlist, skygraph comps, SF3 kinded-store, merlin |
| L1 | **FRAME** | the spine every scape shares — presence, wire, hands, entry | `farmforge/lib` (core) | `net` (wire) · `loom` (providers/routing) · `avatar` (body) · `voice` · `handkit` (hands) · `xrmode` (VR/AR door) · `chime` · `fadehaiku` · `scapecheck` |
| L2 | **SCAPE** | a world: geometry + mood + purpose. Mounts the frame, picks its organs | `public/<scape>/` | roundtable, ballroom, farmforge, dojo… (24) |
| L3 | **ORGANS** | optional systems a scape composes in — each one lib, one object, one sync resource | `farmforge/lib` (opt) | radio, wishtree, dreamseeds, portals, mediawall, dreamskroll, guides/voices, keyboard3d |
| L4 | **UI BLEND** | every action reachable three ways: 2D DOM twin · 3D in-scene surface · VR wrist palette | per-lib | radio panel ↔ 3D console ↔ palette 📻; terminal HUD ↔ DreamSkroll ↔ palette 🖥 |
| L5 | **REALTIME** | the social layer: presence (move/voice) + object-sync (Loom resources) + persistence (SF3 replay) | `net`+`loom`+L0 | portal moves sync; radio broadcast; seeds transfer single-owner |
| L6 | **MYTHOS** | the meaning layer — classifications that make it a game, WITH BUTTONS | everywhere | realms, council, wishes, seeds, doors |

**The rule of the weave:** a new thing declares its layer. Frame code never knows a specific scape.
Organs never hand-roll sync (they register a Loom resource). Mythos is never decoration — it always
has a button (see below).

## The blend (L4) — how frame/scape/UI meet without mess
- One action = three surfaces: **2D twin** (DOM panel, works on phone), **3D surface** (in-scene
  object you can point/grab), **VR palette entry** (wrist 🖐). Ship any one first, but the seam
  (`openUI/hitObject/update`) must allow the other two.
- UI gates: room UI hides outside rooms (`body.room-open`); scapes own their chrome; the frame owns
  entry/exit (xrmode, fadehaiku).
- Hands are the universal cursor: point (beam) → touch, grip/pinch → grab, wrist → palette. Any
  organ's 3D surface must be pointable; grabbables register `userData.id` + Loom idOf.

## Realtime (L5) — the one wire, three currents
1. **Presence** — move/voice/xr fields, 20Hz, interp. "See each other" is sacred (the FarmForge
   milestone). Never blocked by organ traffic.
2. **Object-sync** — Loom resources: `subscribe/publish/route` by kind + id-prefix. New organ = new
   resource descriptor, not a new path.
3. **Persistence** — SF3 replay on join; authoritative single-owner transfer for seeds (no dupes).
Late joiners inherit the live reality. That's what makes it a shared world, not a demo.

## The glue — social circuitry (skills · time · attention · ideas · dreams)
Mark's five currents, mapped to organs that already exist + the two to grow:

| Current | Organ today | The button |
|---|---|---|
| **skills** | SkyGraph ✦ Skill nodes · academy ranks | plant a skill, branch it to a player |
| **time** | presence + sessions + poem log | who's here now (roster), what happened (feed) |
| **attention** | wishtree — answering a wish PAIRS two people | tap a leaf → answer → bloom + seed |
| **ideas** | mindmap · SkyGraph compositions | 💾 save a field, 📂 load another's |
| **dreams** | dreamseeds/dreamballs — made-to-give objects | drop a seed → another takes it (one owner) |

**The missing glue organ = the LOOM FEED (next):** a small realtime "what's flowing" surface —
X answered Y's wish · Z planted a skill · a door opened to farmforge — one Loom `audit` resource,
one rounded panel + 3D ticker. That single organ binds skills/time/attention/ideas/dreams into
one visible circuitry. (Loom.audit already exists headless; it needs its button.)

## Mythos with buttons (the law of the weave)
Every fable earns a control, or it stays in rnd/:
- realms → the SkyGraph lens + BOOP board (filter buttons)
- council → voices that speak + guide chips you click
- wishes → leaves you tap to answer
- seeds → objects you drop/gift/chest
- doors → rings you step through + grab to reposition
- dreamball → the composer (compose → seal → gift) — the encapsulated-dream loop, sovereignty first
  (your creations persist under your name; export/import roads open outward, never lock in)

## Fun UX north-star
Rounded, glowing, tactile, honest. Every action confirms in-fiction (Sifu speaks). Every surface
playable on a phone AND a Quest. Sound + haptic on touch. Zero `Uncaught`. Verify before "done."

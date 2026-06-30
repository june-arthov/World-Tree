# 26 — SCENE FOLDERS — enter new & old scenes as folders

> *The worlds have grown many. A dreamer should not need to know a URL to find a room — they open a
> drawer, see the worlds nested in folders, and step in. New rooms go in a folder too. The library is
> how the many worlds become one navigable tree.*

A **folder system for scenes**: browse, enter, and create scenes as folders — so old and new rooms are
discoverable in one place (and new players can find their way in). Pairs with the wrist-palette (a
folder browser is one of its carousel doors) and with Doors/Portals (the travel spine).

## ═══ GROUNDED — reuse, don't reinvent ═══
| Need | Have |
|---|---|
| The list of worlds + live pop counts + travel | `doors.js` (`WORLDS`, counts, `go`, follow/summon) |
| Folder categories | `classify.js` **7 mythos realms** (Cartograph/Wayfare/Fellowship/Forge/Dreamfield/Sifu/Foundation) |
| A folder-tree UI pattern | **`farmforge` sceneTree** (folders + nodes, collapse/expand, rename) |
| Saved scenes on disk | `game-workspace/rooms/<slug>/{meta,scene,live-objects}.json` + the rooms API |
| Low-friction entry | guest auth + shared `world-tree-dojo` room |

## ⏭ The ralph plan (SF — scene folders)
- **SF1 — Foldered scene browser. ✅ SHIPPED (lib/library.js).** Upgrade the `doors.js` panel to **group `WORLDS` into folders**
  (by realm, or a simple curated set: Worlds / Tools / Experiments / My Scenes), collapsible, with the
  live 👥 pop count per scene. One tap enters; "bring everyone" still works. *(cold + 2-client.)*
- **SF2 — The Library (`lib/library.js` or a `/library` scape).** A dedicated folder browser: folders
  on the left, scenes as cards (glyph + name + who's inside now), search/filter, "enter". Reachable as
  a **wrist-palette carousel item** (plan 25) and a flatscreen panel. *(cold + Quest.)*
- **SF3 — Persist + replay placed objects. ✅ SHIPPED (`9b6ddc0`).** The core was a gap, not a feature:
  the farmforge scapes broadcast `add/update/remove` keyed by `od.id`+`kind` (wish/portal/node/
  lightnode/media/…), which the server never persisted (it only knew legacy `spawn/move/delete` by
  `uuid`), and `join-room` replayed nothing — so every placement vanished on reload. `server/ws/
  kinded-store.js` now records the kinded contract to a SEPARATE `kinded-objects.json` per room
  (legacy untouched; `update` merges so an answer keeps the original text; 8KB + 1000/room caps;
  debounced atomic save) and `handler.js` replays the snapshot to a joiner (and on rejoin) as `add`
  — clients already route `add` through `onObject` and filter by scape, so ZERO client change.
  Verified: unit 6/6, 2-socket replay+merge+disk round-trip, gate 86/86. *Owed: eyes (reload a tab,
  see placements restored).* **Follow-on:** named **"My Scenes"** folders (save-as / load named
  snapshots) on top of this store — the persistence spine it needs now exists.
- **SF4 — New scene from a template folder.** "New scene" → clone a template (blank, or the Round
  Table) into a new slug; you land in it; share the link (the express-invite flow). *(cold + verify.)*

## The law
Reuse `doors`/`classify`/`farmforge`-tree/`rooms` — no new travel engine · folders are a VIEW over the
existing WORLDS + rooms-on-disk, not a parallel store · entry stays one-tap guest-friendly (more
players) · server work stays in `server/**` (never `web/`) · verify with two clients.

## Next
Build **SF1 (foldered Doors panel)** — small, cold-verifiable, immediately useful for discovery — then
**SF2 (the Library)** as a wrist-palette door once plan 25 HW2 lands.

Scrolls: `lib/doors.js` · `server/lib/classify.js` · `public/farmforge/index.html` (sceneTree) ·
`game-workspace/rooms/` · `25_living_hand_wrist_palette` (HW2 carousel) · [[world-doors-unification]].

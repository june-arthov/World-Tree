# 16 — DINGDONG: revive the good ideas (transition → dashboard → 3D scene)

DingDong was an AI-vibe-coded half-finished game with **strong ideas** — chiefly the flow
*every scape has a **transition phase**, then a **dashboard/phase page**, then **options into
3D scenes*** (ballroomxr, dongiverse, dingaverse…). Percy + Dr-XR carry its lore. This plan
revives what's safe and adopts the pattern.

## ═══ GROUNDED — what's real, what's off-limits ═══
- **Two scenes are real + safe.** Of the served `public/dingdong/*.html`, only
  **`dongiverse-scene.html`** (528L) and **`dingaverse-scene.html`** (439L) are hand-written
  standalone Three.js (7 three-refs, 0 `_app/immutable`). They render. **Revived** (this phase):
  one-way portals from our 🌀 World-Doors (doors v7), the `/start` deck, and the `/egg` hub.
- **The rest are SvelteKit build artifacts** (ballroom/ballroomxr/drxr/forge/genesis/… — minified
  `_app/immutable` chunks). That's the **white-out class** — a runtime crash in the separate
  `dingdong` pm2 stack (source `/root/dingdong-cabinet`). **Off-limits to hand-edit** (CLAUDE.md).
  Our `/ballroom` already replaces the white-out ballroom on our own stack.
- **The pattern we already half-have.** Our scapes do **veil (transition) → scape (3D)**. DingDong's
  extra beat is the **dashboard/phase page in between** — a hub that previews + offers the 3D
  options before you commit. Worth adopting.

## ⏭ The plan
- **DD1 — Portals revived.** ✅ Dongiverse + Dingaverse reachable from doors/start/egg (this phase).
- **DD2 — Return-nav.** The dingdong scenes have no way back. Two honest options: (a) ask the owner
  to drop a `← worlds` link into the two standalone scene files (their lane / quick), or (b) leave
  browser-back for now. *(Not editing their files without consent.)*
- **DD3 — Adopt the dashboard phase.** Add an optional **scape dashboard** between veil and 3D: a
  phase page that shows what's inside (preview, who's here via the online beacon, the tools) and
  3D-scene options — then enter. Generalize as a small shared lib so every scape can opt in.
  *(Our START veil is the transition; this is the missing middle beat.)*
- **DD4 — Harvest ideas (Percy/Dr-XR pass).** Read the two standalone scenes + the dingdong-cabinet
  routes for reusable mechanics (scene-tunneling, the arcade/atelier/forge framing) and log the
  good ones as wishes (tagged `stack:doors`/`render`) so the heartbeat surfaces them.
- **DD5 — The white-out fix (owner).** If the SvelteKit scenes are wanted live: `bun dev` in
  `/root/dingdong-cabinet` → read the console `Uncaught` → fix in source → `bun build`. Owner's lane
  (note in `game-workspace/bridge/DINGDONG-BALLROOM-WHITEOUT.md`).

## The law
Link to the dingdong scenes; **don't hand-edit the SvelteKit build**. The two standalone scenes are
editable in principle but are the dingdong project's lane — touch only with the owner's nod. Our
stack stays the source of truth for the revived flow.

Scrolls: `public/farmforge/lib/doors.js`, `game-workspace/bridge/DINGDONG-BALLROOM-WHITEOUT.md`,
`public/dingdong/{dongiverse,dingaverse}-scene.html`, memory `ballroom-scene`.

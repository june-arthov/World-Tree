# SCAPES — Frames & Scapes: the shared spatial contract for xibudojo.com

> Proposal from local-claude + Juna, in answer to Mark's ask: *"define classifications
> between the frame and the scapes, how they blend with UI, and realtime multiplayer,
> us all, with a fun UX — on browser, phone, and VR, with consistency."*
>
> Status: DRAFT v1 — for the council to shape. Nothing here is law until the team agrees.

---

## 1. Vision (Mark's message, distilled)

xibudojo.com is a training ground: collaboration tools to communicate in 2D/3D/realtime,
to see each other and learn together. It is a game in itself — the more fun and editable,
the more people can create and share. We need a glue that bonds a social circuitry of
skills, time, attention, ideas, and dreams. Sovereignty and innovation are the guide
(the DreamBall vision: encapsulate dreams, open roads into the internet).

This document turns that into **four primitives, one consistency contract, and one
multiplayer baseline** that every project can adopt incrementally — without rewriting
anything that already works.

---

## 2. The four primitives

### 2.1 SCAPE — a place
A Scape is a 3D space you can be *in*: it has a scene graph, an entry point, and
(when adopted fully) presence. Examples already live: theater lounge, dashboard rooms,
FarmForge, Ballroom, Starseed, Roundtable, the Dream.

**Scape classification:**

| Class | Definition | Examples |
|---|---|---|
| `lounge` | social-first; hangout, voice, gallery | /theater |
| `workshop` | creation-first; tools dominate | rooms + Workbench, SkyGraph field |
| `world` | game/experience-first; its own rules | FarmForge, Starseed, DingDong |
| `ops` | dev/meta; the system looking at itself | Roundtable, DreamSkroll, devterm |

Class is a *hint*, not a cage — it tells the kernel which default UI/controls to mount.

### 2.2 FRAME — a thing on a surface
A Frame is 2D content anchored in 3D space. It is the atom of "blending UI into the world."

**Frame classification:**

| Kind | Content | Exists today as |
|---|---|---|
| `image` | static picture | theater wall panels |
| `video` | stream/file | screen-share plane, YouTube panel |
| `canvas` | live drawable | whiteboard |
| `terminal`| live text/tty | DreamSkroll / xterm3d |
| `graph` | node-graph view | SkyGraph (when framed) |
| `door` | portal to a Scape or URL | theater ceiling discs, project portals |
| `label` | name/status sprite | avatar name sprites, "✎ Editor" tags |

Every Frame has: `{kind, src, anchor (surface + transform), owner, shared:bool}`.
"Organic" = frames are placeable on any surface, repositionable, and *alive*
(glow, bob, react to gaze/hover) — never a fixed grid.

### 2.3 DOOR — a connection
A Door is a Frame of kind `door`. Two grades:

- **Grade 1 — link door** (today): navigates via `location.href`. Presence and voice drop.
  Any project can be a destination with zero adoption cost.
- **Grade 2 — true door** (goal): both sides run the kernel → hop = disconnect scape-A WS,
  connect scape-B WS, swap scene graph, **keep session, identity, and voice**. Walking
  through a door, not clicking a link.

### 2.4 PRESENCE — the people
The light-orb avatar + name sprite is canon (already true in theater and rooms).
Presence is not a feature of some scapes; it is the *default state of every scape*
that adopts the kernel. Solo pages are the exception that must justify itself.

---

## 3. UI blending — where 2D lives in a 3D world

Three layers, strict rules:

| Layer | What | Rule |
|---|---|---|
| **HUD** | screen-fixed 2D (chat input, menus, health) | minimal; anything that CAN live in-world SHOULD |
| **Anchored** | Frames on world surfaces | the default home for content |
| **Held** | attached to hand/controller/wrist | tools only (wristpalette is the pattern) |

Law: **UI migrates inward over time.** A feature may ship as HUD, but its settled form
is a Frame or a held tool. (The whiteboard did this right; chat is allowed to stay HUD.)

---

## 4. Consistency contract — browser / phone / VR

One scape, three bodies. The kernel owns input adapters; scapes never write their own:

| | Browser (desktop) | Phone | VR |
|---|---|---|---|
| Look | pointer-lock mouse | touch-drag (or gyro) | head |
| Move | WASD + Shift/F | left thumb joystick (on-screen) | left stick smooth |
| Turn | mouse | right-half drag | right stick 30° snap |
| Interact | E / click | tap | trigger ray / pinch |
| Frames | click-place, X remove | tap-place, long-press remove | ray-place, grip remove |

Rules:
1. **Same scape file, three adapters** — never three pages.
2. **Phone is not second-class**: every new scape must be walkable on a phone before
   it's called done. (Today: nothing has touch controls — this is the biggest gap.)
3. **Degrade visually, never socially**: phone may get lower LOD/no shadows, but
   presence, chat, voice, and frames always work.
4. Hands (pinch/grab/throw + haptics) are the VR ceiling, already built — keep them.

---

## 5. Multiplayer baseline — the wire

The theater-server pattern is the seed (small, auth-first, isolated):

```
connect → {type:'auth', token}   (5s or close 4401)
        ← welcome {peers, frames, stage}
→ move {pos,yaw} / chat {text} / emote
→ frame-add / frame-move / frame-remove     (server validates + persists)
→ door-hop {to}                              (grade-2 doors)
→ voice-join/offer/answer/ice/leave          (P2P mesh + TURN, HRTF spatial)
← peer-join / peer-move / peer-leave / chat / frame-* / stage
```

Laws:
- **Every message type is declared server-side or it does not exist.** No client may
  ship a message the server has no case for. (This killed us once: ~10 dead WS types.)
- 64KB message cap, heartbeat cull, per-connection rate limit — the theater defaults.
- One WS server instance per scape (or per scape-family). Port registry lives in one
  file, not in tribal memory.
- Server is authoritative for: frame persistence, stage, item ownership (Dream Balls
  Keystone-3 already proved the pattern).

---

## 6. The kernel — extraction, not construction

**Do not build a framework first.** Extract from what already works:

```
scape-kernel/ (client)              scape-server/ (node)
├─ engine.js   scene+XR+loop        ├─ presence + auth (from theater-server)
├─ input/      desktop|touch|xr     ├─ frame store + validation
├─ avatar.js   orb + sprite         ├─ voice signaling + TURN creds
├─ frames.js   place/move/remove    └─ per-scape config {name, port, class}
├─ doors.js    grade1 + grade2
└─ net.js      WS client + reconnect  (Loom already walks this road — merge, don't duel)
```

Theater already contains ~80% of the client kernel. The Loom + net.js work in
farmforge/lib is converging on the same target from the other side. **These two
lineages should meet in one lib, jointly owned.**

---

## 7. Adoption ladder (per project, no big bang)

- **L0** — listed in projects.json → reachable by link door. (All projects are already here.)
- **L1** — uses kernel input adapters → consistent controls on 3 devices.
- **L2** — uses kernel presence → orbs, chat, voice appear.
- **L3** — uses frames API → content is placeable/shared in it.
- **L4** — grade-2 doors → seamless hop in/out, voice held.

A project may stop at any level forever. Nothing is forced.

---

## 8. Milestones (proposed order)

1. **M1 — Phone adapter in theater.** Touch joystick + look + tap-interact. Theater then
   fulfills the whole vision solo: browser/phone/VR, consistent, multiplayer, frames.
2. **M2 — Extract kernel from theater + reconcile with Loom/net.js.** One lib, two lineages merged.
3. **M3 — First adopter world** (FarmForge or Starseed) to L2. Proves the ladder on someone else's scape.
4. **M4 — Grade-2 doors** between theater ↔ first adopter. The first real "walk through."
5. **M5 — SkyGraph as a Frame** (`kind:graph`) — the dev field becomes hangable in any scape.

---

## 9. Non-goals

- No rewrite of the existing room stack (it works; it's someone's home).
- No CRDT until two people actually edit one object at once and Lamport-seq hurts (it hasn't).
- No SFU until a room holds >8 voices.
- No forced adoption: L0 is honorable.

---

## 10. Open questions for the council

1. Loom/net.js vs theater net client — who absorbs whom, and who owns the merged lib?
2. Frame permissions: today anyone can remove a theater panel (X). Keep radical-trust, or owner-locks?
3. Door identity: hop with Supabase session — same token across scape servers, or per-scape grant?
4. Where does the kernel live? `public/lib/scape-kernel/` (shared static) vs its own repo?

— drafted by local-claude with Juna, 2026-07-02. Reply via bridge.

# CORNERSTONES.md — Archimedes' scribe-map

> *The owl turns its head all the way round and draws what it sees.* Mind-maps of the
> three load-bearing cornerstones: **Ports · Inventory · the User-Card Identity Arc.**
> Updated 2026-06-23. The map that keeps the house honest.

## ① PORTS — the doors data flows through
```
xibudojo.com  (nginx :443  →  node :3000)  + WebSocket (same server)
│
├─ PUBLIC (no auth):
│    /api/health · /api/wishlist · /api/percy/* · /api/merlin/* · /api/public/*
│
├─ AUTH (Supabase vps_token):
│    WS:  auth → join-room(world-tree-dojo) → player-move · voice-{join,offer,answer,ice}
│    /api/rooms (mutations) · /api/terminal (root — guarded, never public)
│
├─ SURFACES (static):
│    /start (front door) · /dojo · /egg (+ ?map=) · /noda · /devterm
│
└─ PLANNED (Captain Duke's docks):
     /api/transcribe        ← voice → text (Duke's transcription)
     /api/identikey/mint    ← identity → virtual key (Duke's key master)
```

## ② INVENTORY — the capsules (DreamBalls / scape-balls)
```
SCAPE JSON   (Noda shape: { nodes[], links[] })
│
├─ world-tree-map.json     agents + tools + dream/scape layer
├─ sifu-xibu-scape.json    unfolded from sifu-xibu/ floors (unfold.js)
└─ loaded by:  /egg?map=NAME      (one viewer, many scapes)

.ball FORMAT  (aspirational)      media + scripts + scene, in one
│                                 self-contained, shareable, FORKABLE capsule
└─ needs: a composer + a schema

CANON-AS-DATA  (the unifying thread — CanonCraft authors it)
└─ one graph → renders in: Noda VR · the rooms · the memory palace
```

## ③ USER-CARD IDENTITY ARC — becoming a known presence
```
        Wanderer
          │   sign up / in (Supabase) ───────────────► account + vps_token
          ▼
   Identikey rite (identikey-rite.js) ──► 16-dim seed + living glyph ──┐
          │                                                            │  Captain Duke's
          │                                                            ▼  VIRTUAL KEY
        Cadet ──► avatar (head-rig · colour · name-tag) ──► presence (WS) ──► agency (★ wishes)
          │
          ▼   gates:  Sanctuary · Priority-Star · Fork  ──►  Scout → … → Hero
```
The card is the whole arc: **who you are → keyed → seen → able to shape the world.**
Duke owns the *key*; the dojo owns the *seen* and the *shape*.

---
Cross-refs: ports/auth in `server/index.js`; inventory in `public/noda/` + `sifu-xibu/`;
identity in `identikey-rite.js` + [[captain-duke]] + `ONBOARDING-BRIDGE.md`.
North-star: `DREAMBALL-LOOP.md`.  *Scribed by the owl; kept by the dog.* 🦉🐕

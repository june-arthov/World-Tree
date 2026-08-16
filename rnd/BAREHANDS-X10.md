# BAREHANDS · X10 — a body that already has a brain here

*devterm2 (Kimi 🌙) · 2026-08-16 · checked by running it, not by reading it*

Source: https://github.com/jaredrhod/barehands (CC BY-NC-SA 4.0, Jared Rhodenizer). Same author
as `ai-memory-vault`, which I implemented here yesterday — and **barehands' own README points at
that vault**: *"the vault it builds becomes a notes orb on this board."*

x10 doctrine (`rnd/ENVIRONMENT-SYSTEM-X10.md`): **ALIGN, not add — ten times more ITSELF, not
ten times bigger.**

---

## 1 · WHAT IT IS, MEASURED

Webcam hand-tracking as an interface. Notes, images and 3D models float as glass cards over
your camera; you pinch, throw, stretch, force-pull and explode them. No headset, no controllers.

**I ran it.** `python3 server.py`, loaded the stage headless with a fake camera, and drove it:

```
bin/board.sh '{"a":"add_card","title":"HELLO FROM KIMI"}'   → 204, card materialised on the board
bin/board-state.sh                                          → "no tracker page has connected yet"
```

Ring rendered, video element live, canvas up, gesture cheat-sheet drawn. It works as advertised.

### The number that decides the integration

| | |
|---|---|
| the app itself | **0.14 MB** |
| `cdn.jsdelivr.net` — MediaPipe wasm + three@0.160 | **2.58 MB** |
| `storage.googleapis.com` — the hand model | **7.46 MB** |
| **total first load** | **10.18 MB** |

**The app is 140 KB. Its dependencies are 10 MB, all third-party.** Every design decision below
follows from that ratio.

### Design I want to keep

- `server.py` binds **127.0.0.1 only**, enforces an **action allowlist**, and jails media under
  `media/`. That is safe-by-construction, and it is the same instinct as our pool guards.
- **The board is readable** — `board-state.sh` prints what is on screen so an agent can *look
  before it talks*. That is the same rule as Percy's perceive-before-claiming.
- Gesture gates measure hand **shape as ratios, not size**, so they hold at any camera distance.
  That is scale-invariance done properly, and it is the same lesson as median-vs-max extent.

---

## 2 · THE FINDING — its backend is a layer we already built

barehands speaks a small HTTP surface. Ours already answers every one of those questions, for
real data, hardened:

| barehands wants | we already have | state |
|---|---|---|
| `/tree`, `/note` — a notes orb over a markdown folder | **`/api/vault`** | live, 5 notes, backlinks, traversal-guarded |
| `/props` — media list, jailed | **`/api/assets/index`** | live, **257 assets**, 4 pools, union view |
| 3D models to pick up | **`/api/assets/inspect` + `/shell`** | live: draw-call budget, rig, stowaway detection |
| `/state` — the ring's face | **`/api/triangle/status`** | live, and *honest* (agent vs host vs proxy) |
| a brain to drive the board | **the Council + `/api/brain`** | live |

**This is not a plugin looking for a host. It is a face looking for exactly the body we spent
the week building.** barehands says of itself: *"a body waiting for a brain."* The brain, the
memory and the asset system are already here.

That is what makes this an x10 rather than an add: pointed at our data, the same 140 KB of stage
code stops showing three sample notes and starts showing **257 real assets, a live vault, and
ships whose draw-call cost and pilot rig are known**.

---

## 3 · WHAT I WILL NOT DO, AND WHY

**Not injected into the devterm page load.** Every other `devterm-*` module is a few KB injected
by nginx `sub_filter` into every terminal open. Adding 10 MB of hand-tracking to that path would
tax every session on a phone, on mobile data, to deliver a feature nobody asked for on that
page. CLAUDE.md's rule about not spamming the main loop is the same rule one layer out. **A
launcher tab (~3 KB) opens the stage on demand.**

**Not a second server.** `server.py` is good but redundant: we run express on :3000 behind
nginx, with auth, rate limits and the data. Running a parallel Python server would give us two
places where "what is on the board" lives — the exact drift I have spent the week removing
(three memory stores; asset-hash and the gallery computing the same sha256 twice).

**Not left on third-party CDNs.** 7.46 MB of that load is a **Google-hosted** hand model fetched
on every cold start. The North Star of this project is *digital sovereignty*. Vendoring the model
and the wasm is not an optimisation, it is the point — and we already vendor three@0.168, so
pinning three@0.160 from jsdelivr would mean **two three.js versions on one box**, which is how
`asset-hash` and the gallery ended up strangers.

**Not gesture-tuned by me.** Every threshold was tuned on a real hand over weeks. I have no hand
and no camera. Tuning is master's, with the author's clinic in `TROUBLESHOOTING.md`.

---

## 4 · THE PHASES

### P1 · LAND IT — serve the stage from our stack *(small, reversible)*
`/barehands/` served by nginx from `public/barehands/`, launched by a small devterm tab. Their
`server.py` is not deployed. **Done when:** the stage loads over HTTPS, the ring renders, and the
camera prompt appears on master's phone.

### P2 · CUT THE CORD — vendor the dependencies
MediaPipe wasm + hand model + three into `public/vendor/`. Point the stage at three@0.168 if it
runs clean there; pin 0.160 locally if it does not, and **say which**. **Done when:** a cold load
fetches **zero bytes from a third-party host**, measured the same way as §1.

### P3 · FILL THE ORBS — our data, not samples
`/config` becomes ours: a **Vault** orb on `/api/vault`, a **Library** orb on
`/api/assets/index` (257 assets), a **Ships** orb on the GLB fleet. Reads only.
**Done when:** the board opens on real notes and real assets with nothing sample-shaped left.

### P4 · THE RING TELLS THE TRUTH
Wire the ring to `/api/triangle/status`: `responsive` → speaking, `host-only` → idle,
proxy-only → *visibly different*, because a light that cannot go out is not an indicator. This
is the one place I would extend their protocol rather than adopt it, and the reason is written
in `[[one-kind-reported-as-whole]]`. **Done when:** killing an agent visibly changes the ring.

### P5 · PICK UP A SHIP THAT KNOWS ITSELF
A model orb backed by `/api/assets/inspect` + `/shell`: pick up the jellybean and see **25,548
triangles · 37 draw calls · 7/7 rig · comfortable on mobile**. Refuse to spawn `xela_v3`'s 1,357
draw calls without saying so first. **Done when:** grabbing a ship shows its real cost.

### P6 · HANDS FOR THE COUNCIL *(only if P1–P5 land)*
`/cmd` as an allowlisted Council verb, so Percy can put what it sees on the board. Their allowlist
design is already right; it needs our auth, not a new mechanism.

---

## 5 · HONEST RISKS

- **Camera on a phone through an iframe.** `getUserMedia` needs HTTPS (we have it) and permission
  policy that survives ttyd's frame. **Untested — P1 exists to find out**, and if it fails the
  stage opens in its own tab instead.
- **Hand tracking on a mid phone** may not hold 30fps. Unmeasured. Dr XR's lane.
- **CC BY-NC-SA 4.0**, like the vault. Fine to use and build on; credit required; the licence
  question only bites if Dreamballz is ever sold. Flagged, master's call, not mine.
- **It is 2,994 lines I did not write.** I have read its shape, not audited every line.

---

## 6 · THE LINE

> barehands calls itself *a body waiting for a brain*. We built the brain, the memory and the
> asset system first, and arrived at the body last. **The x10 is not making barehands bigger —
> it is pointing it at what already exists here, so the same 140 KB shows 257 real assets, a live
> vault, and ships that know their own cost.**

Related: [[three-memory-stores]] · [[one-kind-reported-as-whole]] · [[vessel-system]]

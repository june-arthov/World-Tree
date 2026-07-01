# 30 — DREAM REALMS: asset-backed seeds + cross-realm handoff (Keystone 3½ / 4)

> *A Dream Seed should be able to hold a real creation, and a dreamer should be able to carry it
> between worlds and gift it. We shipped the safe core (authoritative single-owner transfer +
> player-owned bag + cross-world re-drop). This is the design for the two realm-scale steps left.*

Builds on: `rnd/DREAMBALLS-MASTER.md` (Keystone 3/4), `server/ws/transfer-store.js` +
`lib/dreamseeds.js` (shipped: a40ead6 / 28ead71 / e2b0c67), SF3 `kinded-store.js`, `lib/doors.js`
+ `portals.js`, `lib/glb.js`, the Upload tool (memory `[[upload-tool]]` — uploads persist as
`assetUrl` GLB records). Memory: `[[dreamballs-master-keystones]]`.

## Where we are (the shipped floor)
- A seed is `room-object-sync kind:'seed'` with `item:{itemId,type,name,data,acquiredAt,source}`.
- Pickup is **server-authoritative** (`dream-transfer`) → single owner, no dupe; SF3 removes the
  taken seed so it never replays; `transfer-log.json` is the audit source-of-truth.
- Inventory is player-owned `localStorage` → already **carries across scapes/portals**; the 🎒 bag
  re-drops any item into the current world.
- **Gap:** the seed's `data` is thin (a name + notes). It can't yet hold the actual *creation*
  (a composed dreamball / GLB), and portal traversal is a full page reload (voice re-establishes).

## ═══ PART A — Asset-backed Dream Seeds (Keystone 3½) — ✅ SHIPPED (9b61bb9 + 00a5057) ═══
**Goal:** a seed can BE a creation — a composed dreamball or an uploaded model — that renders as
its real geometry and travels intact.

**The hard constraint (don't fight it):** SF3's kinded-store caps an object at **8 KB** and refuses
larger — deliberately, so nobody inlines a GLB/data-URI into the sync/persist path (that bloats the
room + the WS). Therefore **seeds reference assets, they never embed them.**

**Design:**
1. **Capture.** When a dreamer drops their creation as a seed, serialize it once via `glb.js`
   (GLTFExporter) → upload through the EXISTING upload seam → get a durable `assetUrl` (the same
   path the Upload tool already uses; S3/local per `s3.js`). The seed's `item.data = { assetUrl,
   kind:'glb', thumb }` — a URL + a tiny data-URI thumbnail (≤ ~4 KB, cap-safe), never the mesh.
2. **Render.** `dreamseeds.build()` gains an optional loader: if `item.data.assetUrl`, lazy
   `GLTFLoader.load(assetUrl)` into the seed group (fallback to the golden icosahedron while it
   loads / on error). Feature-detect `THREE.GLTFLoader`; degrade if absent.
3. **Carry + re-drop.** Inventory already persists; the `assetUrl` survives in `localStorage`, so
   re-dropping in another realm re-references the same asset (no re-upload). Pickup still goes
   through the authoritative transfer unchanged.
4. **Thumbnail in the bag.** The 🎒 panel shows `item.data.thumb` (or the type chip) per row.

**Refuse:** inlining GLB/geometry into objectData; raising the 8 KB cap; a second asset store.
**Verify:** 2-socket (a seed with `assetUrl` reaches a peer, pickup single-owner, asset loads
client-side); asset never crosses the sync path > 8 KB (grep/instrument); eyes: drop a composed
ball → it renders as itself for a peer → they take it → it's in their bag → re-drop elsewhere.

## ═══ PART B — Cross-realm handoff (Keystone 4) ═══
**Goal:** carrying dreams between worlds *feels* continuous.
- **B1 — Arrival greeting. ✅ (this turn)** On entering a scape with a non-empty bag: "🎒 you carry
  N seeds — 🌰 re-drop to gift them." Makes the carry visible; the tangible first taste of handoff.
- **B2 — Gift-on-arrival.** A one-tap "gift my newest seed here" from the arrival toast (drops the
  most-recent bag item at your feet). Cheap; builds on `dropFromBag`.
- **B3 — Voice continuity.** TODAY each portal is a full page reload, so the WS + WebRTC voice
  re-establish (~1–2 s silence). True continuity needs single-page realm swaps (no reload) — a big
  architectural change (shared `net`/`voice`/scene-teardown across realms). **Deferred + flagged:**
  document the reload cost; do NOT fake it. Revisit only if/when scapes become SPA-navigated.
- **B4 — Realm inventory chest. ✅ SHIPPED (`2993b0a`).** A per-scape shared Dream Chest fixture
  (`ds.chest([x,y,z])`): tap to deposit your newest bag seed at a ring slot around it (drop-at-pos);
  take via the existing authoritative pickup (single owner); live '🎁 Dream Chest · N' count. Reuses
  seeds + transfer — no new server verb. In all 4 scapes.

## The law
Reference assets, never inline them (respect the 8 KB cap) · pickup stays server-authoritative ·
inventory stays player-owned (localStorage) so carry is free · don't fake voice continuity across a
reload · reuse glb.js + the upload seam + doors/portals · verify every step with 2 sockets ·
`web/` untouched.

## Phase order
~~DS-core (authoritative transfer)~~ ✅ · ~~bag + cross-world re-drop~~ ✅ · **B1 arrival greeting** ✅
→ ~~**A (asset-backed seeds)**~~ ✅ shipped (server accepts GLB + glb.exportBuffer/loadURL + dreamseeds renders assetUrl + composer seals→uploads→drops; rolled to all scapes) →
**B2 gift-on-arrival** (cheap) → B4 realm chest → B3 voice continuity (only with SPA realms).

# ASSET-X10-STATUS — live audit of every service, store, and front-end that touches assets

**Audited:** 2026-08-26 · **Source of truth:** `rnd/ASSET-SYSTEM-X10.md` (2026-08-09) · **Changed since X10 doc?** YES — three new services shipped (asset-index, asset-hash, asset-shelf, asset-compare), a third inventory front-end appeared (/inventoryv2/), and provenance landed in library.js.

---

## 5 Asset Services (as documented in X10)

| # | Service | File | Route prefix | Store(s) | Serve mode | Reaches | Status |
|---|---------|------|---------------|----------|------------|----------|--------|
| 1 | **library.js** | `server/services/library.js` | `/api/public/library/*` | `game-workspace/library-uploads/` | **attachment** (Content-Disposition + nosniff on every read) | `/inventory/` only | ✅ Live. Provenance (Phase 4) partially shipped — `.provenance.json` sidecar records owner when upload is IdentiKey-signed. Soft-delete to `.trash/`. 80MB/file, 2000 file cap. |
| 2 | **forge-media.js** | `server/services/forge-media.js` | `GET /api/forge/media` | `game-workspace/uploads/` + `game-workspace/assets/` | **inline** (static Express mounts — required by GLTFLoader/textures) | Forge Content Browser | ✅ Live. Read-only over two dirs. Scans uploads + assets, classifies by extension, caps at 500 items. Does NOT see library-uploads. |
| 3 | **assets.js** | `server/services/assets.js` | `/api/public/upload`, `/api/public/uploads`, `/api/public/env-library`, `/api/assets`, `/api/assets/:filename` (DELETE) | `game-workspace/uploads/`, `game-workspace/assets/`, `game-workspace/avatars/` | **inline** (static mounts for all three dirs) | Forge, devterm compositor, scape env picker | ✅ Live. Whitelists image/video/audio/glTF/HDRI on upload. DELETE available. Also serves compositor state and curated sky list. |
| 4 | **inventory.js** | `server/services/inventory.js` | `/api/inventory`, `/api/inventory/:name`, `/api/inventory/remove` | `data/inventory.json` (IdentiKey-signed dreamball catalogue) | N/A — JSON, not file bytes | `📦` catalogue in forge/scapes | ✅ Live. Dreamball/v1 signed catalogue, 24 balls/dreamer, 400 objects/ball, 256KB cap. Owner-only write via IdentiKey. Harness append (Plan 18). |
| 5 | **forge-dreamball.js** | `server/services/forge-dreamball.js` | `POST /api/forge/dreamball`, `GET /api/forge/dreamball/:fp/composition`, `GET /api/forge/dreamball/:fp/verify` | `/var/www/scenes/` + `data/dreamballs/` (via jelly-server :9808) | **inline** (scenes served via nginx/HTTP) | Gallery, `/worlds/`, dreamball mint | ✅ Live. Mints signed `.jelly` DreamBalls via jelly-server. Optional maker binding via IdentiKey. Links composition to scene record. |

## 4 New Post-X10 Services (shipped since the X10 doc was written)

| # | Service | File | Route prefix | What it does | Phase |
|---|---------|------|---------------|-------------|-------|
| 6 | **asset-index.js** | `server/services/asset-index.js` | `GET /api/assets/index` | **Phase 1 (ONE READ):** Union of every asset pool — library, uploads, assets, scenes. Tagged with pool, kind, serve mode, and provenance. Moves nothing, deletes nothing. | P1 ✅ shipped |
| 7 | **asset-hash.js** | `server/services/asset-hash.js` | `GET /api/assets/hash` | Content fingerprints (SHA-256 + base58) per asset, lazy + cached on disk by (path, size, mtime). The foundation for dedup and ball identity. | P2 ✅ shipped |
| 8 | **asset-shelf.js** | `server/services/asset-shelf.js` | `GET/POST /api/public/assets/shelf` | Folders + instances keyed by content hash (adopted from forge-gallery.js's folder model). Crossing: `take`/`drop` verbs for hash-keyed ownership. | P2+ ✅ shipped |
| 9 | **asset-compare.js** | `server/services/asset-compare.js` | `GET /api/assets/duplicates`, `GET /api/assets/compare` | Duplicate detection and pairwise comparison over fingerprinted assets. Reports honestly; does not delete. | P2+ ✅ shipped |

## 6 Stores (filesystem paths)

| # | Store | Path | Written by | Read by | Serve mode | File count (live) | Size (live) |
|---|-------|------|------------|---------|------------|-------------------|-------------|
| 1 | **library-uploads** | `game-workspace/library-uploads/` | library.js | library.js, asset-index.js, asset-hash.js, asset-shelf.js, asset-compare.js | attachment | 8 (+ .trash/ + .provenance.json) | ~17.8 MB (dominated by jelbean_ship.glb) |
| 2 | **uploads** | `game-workspace/uploads/` | assets.js | assets.js, forge-media.js, asset-index.js, asset-hash.js, asset-shelf.js, asset-compare.js | inline | 136+ (images, audio, models) | ~975 KB smallest files, many MB total |
| 3 | **assets** | `game-workspace/assets/` | assets.js | assets.js, forge-media.js, asset-index.js, asset-hash.js, asset-shelf.js, asset-compare.js | inline | 16 (large GLBs, HDRs, models) | ~130 MB |
| 4 | **avatars** | `game-workspace/avatars/` | assets.js (category=avatar) | assets.js, static mount `/workspace/avatars/` | inline | 5+ | small |
| 5 | **scenes** | `/var/www/scenes/` | forge-dreamball.js, scene-watcher.js | nginx, forge-dreamball.js, asset-index.js (deep scan) | inline | 20+ subdirs | varies |
| 6 | **dreamball catalogue** | `data/inventory.json` | inventory.js | inventory.js, ballspawn.js, asset-shelf.js (via harness) | N/A (JSON API) | 11 KB | ~4 dreamers |

**Plus the data stores spawned by post-X10 services:**
- `game-workspace/asset-hash-cache.json` (33 KB) — fingerprint cache
- `game-workspace/asset-shelf.json` (672 B) — folders + instances
- `game-workspace/library-uploads/.provenance.json` — per-file owner tracking (Phase 4 provenance)
- `data/dreamballs/` — minted DreamBall records (via jelly-server)

## 4 Front-ends (as documented in X10)

| # | Front-end | Path | API consumed | What it does | Status |
|---|-----------|------|--------------|-------------|--------|
| 1 | **Inventory v1** | `public/inventory/index.html` | `/api/public/library/*` | Shared file pool — upload any file, browse, download, soft-delete. Tracks "mine" in localStorage. | ✅ Live |
| 2 | **Inventory v0** | `public/inventoryv0/index.html` | `/api/inventory`, `/api/forge/media`, `/api/public/env-library`, dreamball endpoints | DREAMBALLS Asset OS blueprint. Shows DEFINITION vs INSTANCE, explicit gaps for what doesn't exist yet. | ✅ Live (blueprint/diagnostic) |
| 3 | **Forge Content Browser** | `public/forge/index.html` (+ `forge-media.js` backend) | `/api/forge/media` | 3D/2D/Audio/Video/Env asset picker in the forge. Models, images, audio, env maps, splats. | ✅ Live |
| 4 | **📦 Dreamball Catalogue** | `public/farmforge/lib/ballspawn.js` | `/api/inventory/:name` | Lists YOUR signed dreamball catalogue, spawns objects into scapes. | ✅ Live |

## 1 New Post-X10 Front-end

| # | Front-end | Path | API consumed | What it does | Status |
|---|-----------|------|--------------|-------------|--------|
| 5 | **Inventory v2** | `public/inventoryv2/index.html` | `/api/assets/index`, `/api/public/library/*`, `/api/assets/hash`, `/api/assets/duplicates`, `/api/assets/shelf`, plus all four existing pool endpoints | Synthesis surface: every pool in one view, DEFINITION vs INSTANCE (from v0), real upload/delete (from v1), cross-pool union (from asset-index), fingerprint and dedup (from asset-hash/compare), folders (from asset-shelf). | ✅ Live (offered for reconciliation, per Phase 5) |

## Client-side libs that touch assets

| File | Role | API used |
|------|------|----------|
| `public/farmforge/lib/library.js` | Scene folder browser (SF1) — enters worlds, not asset files | Doors.WORLDS (scene list) — no asset API |
| `public/farmforge/lib/ballspawn.js` | Dreamball spawner + forgeobj builder (DB3) | `/api/inventory/:name`, room-object-sync |
| `public/farmforge/lib/dreamseeds.js` | Dream Seed mechanics (drop/pickup/transfer) | room-object-sync, dream-transfer |

**Note:** `farmforge/lib/library.js` is NOT an asset library — it is a scene folder navigator that groups Doors.WORLDS into 🏛 Worlds / 🛠 Build / 🌀 Beyond. It has no relationship to the asset services despite the name collision.

## The diagnosis from X10, verified live

> Someone uploaded `jelbean_ship.glb`, a 17 MB 3D model, through `/inventory/`.
> `/api/public/library/media` → jelbean_ship.glb ✓ present
> `/api/forge/media` → 136 items, jelbean_ship.glb ✗ ABSENT

**This is still true.** `jelbean_ship.glb` (17.8 MB) sits in `game-workspace/library-uploads/` and is visible via `/api/public/library/media` but invisible to the Forge Content Browser because `forge-media.js` only scans `game-workspace/uploads/` and `game-workspace/assets/`.

**The fix is Phase 1 (ONE READ), which IS shipped:** `/api/assets/index` now unions all four pools including library. Inventory v2 reads it. The Forge Content Browser itself (`public/forge/`) still calls `/api/forge/media` exclusively — that panel has not been updated to also call `/api/assets/index`.

## Phase status

| Phase | Goal | Status |
|-------|------|--------|
| **Phase 1 · ONE READ** | Single read-model across every pool | ✅ Shipped (`asset-index.js` → `/api/assets/index`). Live, verified. |
| **Phase 2 · ONE VOCABULARY** | Grep-able headers in every service | ⬜ Partial — `asset-index.js`, `asset-hash.js`, `asset-shelf.js`, `asset-compare.js` all have x10-doctrine headers. The original 5 services do NOT yet have them. |
| **Phase 3 · CROSSING** | Explicit promote verb (library → forge-usable) | ⬜ Not shipped. asset-shelf.js has `take`/`drop` for hash-keyed ownership, but no pool-to-pool copy verb. The divergence in serve modes (inline vs attachment) is the deliberate blocker. |
| **Phase 4 · PROVENANCE** | Uploader + timestamp + source per asset | 🔶 Partial — `library.js` records owner when IdentiKey-signed; past uploads stay `owner:null` forever. Other pools (uploads, assets, scenes) have NO provenance. |
| **Phase 5 · ONE FRONT DOOR** | Reconcile /inventory/, /inventoryv0/, /inventoryv2/ | ⬜ Owner's call (per X10). /inventoryv2/ was shipped as a synthesis but does not replace either predecessor. |

## What changed since ASSET-SYSTEM-X10.md was written

1. **Phase 1 shipped.** `asset-index.js` is a live read-only union of all four pools (`/api/assets/index`). It is the single answer to "what assets exist?" that the X10 doc said was missing.
2. **Three more services shipped.** `asset-hash.js` (content fingerprints), `asset-shelf.js` (folders + instances by hash), `asset-compare.js` (duplicate detection). These are Phase 2 and Phase 2+ work.
3. **Provenance partially landed.** `library.js` now writes `.provenance.json` with `{owner, uploadedAt}` for IdentiKey-signed uploads. Unsigned uploads (the no-login default) remain `owner:null` — exactly as the Phase 4 doc specifies.
4. **A third inventory front-end appeared.** `/inventoryv2/` is a synthesis that reads ALL pool endpoints plus the new x10 services. Phase 5 reconciliation is still the owner's call.
5. **The core gap remains:** jelbean_ship.glb is still invisible to the Forge Content Browser panel because that panel calls `/api/forge/media` and not `/api/assets/index`. The data is available; the forge UI just hasn't been wired to it yet.
6. **Serve-mode divergence is documented and preserved.** `asset-index.js` tags every item with `serve:"inline"` or `serve:"attachment"`, making the security boundary machine-readable. Phase 3 crossing must respect this — blindly copying a `.zip` or `.html` into the inline-served pool would be a security regression.
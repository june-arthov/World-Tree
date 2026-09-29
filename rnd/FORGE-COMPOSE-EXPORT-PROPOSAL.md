# FORGE COMPOSE + EXPORT — server proposal (x10 #5 + #10)
*(Fable · 2026-09-04 · for owner review + promote · AGENTS.md rule 4: this is a proposal, not a server edit)*

The last two x10 tools — **#5 Dreamball Composer** and **#10 Round-Trip Export** — are client-side
*built* (see `public/dreamfield1/field-compose.js`), but they need ONE new server endpoint each to
actually mint/export. Both endpoints are small, read-only over the filesystem, and mirror the
existing dreamball pipeline (`server/services/dreamball.js`) exactly. This doc is the contract to
promote; nothing in `server/**` has been touched.

## The client side (already shipped)

`field-compose.js` multi-selects placed assets, captures each one's live pose + scale + truth, and
produces a composition payload:

```json
{
  "version": 1,
  "count": 2,
  "assets": [
    { "name": "bc0e2083", "pos": [12.34, 5.0, -3.1], "quat": [0, 0, 0, 1],
      "scale": [2.5, 2.5, 2.5], "sizeM": 0.086 },
    { "name": "eb158f57", "pos": [0, 0, 20], "quat": [0.7, 0, 0, 0.7],
      "scale": [1, 1, 1], "sizeM": 0.135 }
  ]
}
```

It POSTs this JSON to the two endpoints below. Until they exist, the tool reports "endpoint not
live" and shows the captured payload — it never fabricates success.

## Proposed endpoint 1 — #5 mint from field

```
POST /api/dreamball/from-field
body: the composition payload above, plus { "name": "optional title" }
```

Behaviour (mirrors `from-wish`, but the source is a composition, not a wish):
1. Validate `assets` is a non-empty array of ≤ 50 objects, each with `name`, `pos[3]`, `quat[4]`,
   `scale[3]` (all finite numbers) — reject otherwise with 400.
2. Build a dreamball manifest in the SAME shape as `from-wish`:
   ```js
   {
     id: 'dreamball-' + randomhex(4),
     wish_id: null,                 // composed from the field, not a wish
     name: name || 'field composition',
     author: 'dreamer',
     intent: 'composed in the field from ' + count + ' placed assets',
     status: 'formed',
     shape: { format: 'composition', assets: <the validated assets> },
     constraint: { max_size_mb: 50, publish_realm: 'dreamfield' },
     created: now, scene_id: null
   }
   ```
3. `saveDreamball` + push to `index.json` (same as `from-wish`).
4. Return `{ success, dreamball }`. (The existing `grant` → `to-forge` → `complete` locks then carry
   it the rest of the way — no new flow, just a new entry point.)

## Proposed endpoint 2 — #10 export to forge

```
POST /api/forge/export-composition
body: the composition payload above, plus { "scene_name": "optional" }
```

Behaviour (mirrors `to-forge`'s manifest write, but the manifest IS the composition):
1. Validate as above.
2. Write a forge manifest to `/var/www/scenes/<id>_forge_manifest.json`:
   ```js
   {
     manifest_version: '2.0',
     scene_name: scene_name || 'field-export-' + shorthex,
     source: 'dreamfield',
     assets: <the validated assets>,
     created: now
   }
   ```
3. Return `{ success, scene_id, manifest_path, next: { editor: '/forge/?composition=<id>' } }`.

Both endpoints are ~30 lines, additive, and touch only `dreamball.js` / a new `forge-export.js`
service (or the existing forge service). They introduce no new dependencies and no auth surface
beyond what `from-wish`/`to-forge` already accept.

## What the owner promotes

Either:
- add `POST /api/dreamball/from-field` to `server/services/dreamball.js`, and
- add `POST /api/forge/export-composition` to the forge service (or a new `forge-export.js`).

Once promoted, the client tool's two buttons light up with no further client change — the payload
shape is already the contract.

## Verification plan (after promote)

`field-compose` self-test is green; live check: place 2 assets → select → MINT → assert
`dreamball.id` returns + `/api/dreamball/list` shows it → EXPORT → assert `scene_id` + manifest file
exists at the returned path.

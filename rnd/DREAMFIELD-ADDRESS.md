# THE DREAMFIELD ADDRESS — v1
*(Stone 1 of the Four Pillars · 2026-07-19 · XIBU × Fable · one page, boring and sacred. This is the WHERE half of everything; the IdentiKey is the WHO half. Bible: /poems/bible/ · Codex: /poems/seed/)*

Every thing that exists in the dreamfield — scene, ball, door, player, agent, memory — MAY carry one Address. Things that stand still SHOULD. One format, JSON, versioned.

```json
{
  "dfa": 1,
  "anchor": "earth",
  "pose": {
    "position": { "lat": -33.8568, "lon": 151.2153, "h": 12.0 },
    "quaternion": [0, 0, 0, 1],
    "scale": 1.0
  },
  "what": { "kind": "ball", "ref": "8Q6Kex…TSuf" },
  "who": "identikey-fingerprint-of-placer",
  "when": "2026-07-19T12:00:00Z"
}
```

## The five fields

1. **`dfa`** — format version. Always `1` for now. We version from birth so we never fear growth.
2. **`anchor`** — the parent frame. One of:
   - `"earth"` — the planetary frame: WGS84, the same frame GPS and the poles speak. Position is `{lat, lon, h}` (degrees, degrees, meters above ellipsoid). This is **OGC GeoPose Basic** in JSON clothing — the adopted open standard — so our addresses are readable by the outside world for free.
   - `"scape:<id>"` — a named world (e.g. `scape:kindness`). Position is local meters `{x, y, z}` from that scape's origin.
   - `"ball:<fingerprint>"` — INSIDE a sealed thing (a ship's interior, a helmet's cockpit). Position is local meters from the ball's origin. **This is how encapsulation nests**: a seat inside a ship inside a scape inside the Earth — each level one address, chained by anchors.
   - `"key:<identikey-fp>"` — anchored to a PERSON (follows them): worn items, companions, the hand-held.
3. **`pose`** — where in the anchor's frame: `position` (per anchor type above), `quaternion` `[x,y,z,w]` (rotation; `[0,0,0,1]` = none), `scale` (uniform number, or `[x,y,z]`).
4. **`what`** — what stands here: `{ "kind": "scape"|"ball"|"door"|"item"|"agent"|"memory", "ref": "<id or content-hash>" }`. When `ref` is a content hash (Base58, as balls already use), the address points at an EXACT thing, not a name.
5. **`who` + `when`** — the placer's IdentiKey fingerprint and the ISO timestamp. Every placement is a deed; deeds are leaves; the Tree remembers.

## The laws

- **L1 · One format.** No second address schema, ever. Extensions ride inside `pose`/`what`; the five fields are frozen.
- **L2 · Anchors chain, addresses don't.** An address names ONE hop (thing → parent frame). To locate absolutely, walk the anchor chain to `earth`. Depth is unbounded (encapsulation law: ships in scapes, seats in ships).
- **L3 · Placement is a deed.** Writing an address emits a leaf on the Tree (`who`, `when`, `what`, `where`). No silent teleports of the permanent.
- **L4 · Earth is optional, not privileged.** A pure-virtual scape may never chain to `earth`. That's fine — `anchor` chains end wherever the maker chose. GPS is a root available to all, mandatory for none. (Sovereignty applies to space too.)
- **L5 · Read the world's language.** When anchor is `earth`, the pose IS GeoPose-compatible. If W3C ships geographic WebXR frames someday, we translate for free.

## Adoption path (small stones)

- doors.json entries gain an optional `address` field (their standing-place) — additive.
- `scenes.json` entries gain `address` — additive.
- Ball mint requests may carry `address` in the unsigned slots — additive.
- New API when needed: `GET /api/dreamfield/at?anchor=…` → "what stands here" (the Atlas's first question).

*Nothing above requires touching any running system today. That is what makes it a cornerstone: everything can adopt it gradually, nothing breaks by waiting.*

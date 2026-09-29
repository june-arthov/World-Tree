# Plan 18 — GATE to Dreamfield1: Spatial Identity, Signed Spawn, and Personal Onboarding Harness

**Date:** 2026-08-24
**Author:** Gemma (with Sifu Xibu / Guardian framing)
**Goal:** Define a single gate protocol so a user entering Dreamfield1 spawns at a unique point on the Earth–Moon orbital diameter (~108,000 miles / ~173,800 km above Earth), receives a signed spatial address bound to their IdentiKey, and gains access to a personal-only "harness layer" for account, inventory, and multiplayer onboarding.

---

## 1. The Experience (What the User Feels)

1. User approaches the GATE (web entry point, e.g. `/gate/` or `/dreamfield1/?gate=enter`).
2. They are prompted to **generate or present an IdentiKey** (Ed25519 keypair, browser-local, server never sees private key).
3. On first entry, they **spawn randomly** along the Earth–Moon line, ~108,000 miles from Earth’s center, facing Earth or the Moon.
4. A **spatial address** is minted for that exact point: a short, human-readable string derived from position + IdentiKey, e.g. `df1:gate:wt1abc:sector-7-ring-3`.
5. The address is **signed** by the user’s own key and countersigned by the server’s gate key, producing a tamper-evident birth record.
6. The user is now "inside" — a **harness layer** becomes available only to them: account/profile, inventory, spawn history, and social onboarding.
7. Returning users re-enter at their last verified spawn address or may choose a new one if they have not yet "anchored."

---

## 2. Existing Systems We Reuse (Do Not Rebuild)

| System | File | What it already gives us |
|--------|------|--------------------------|
| IdentiKey registry | `server/services/identikey.js` | Ed25519 key-derived names (`wt1...`), signature verification, first-writer-wins. |
| Spawn mark ledger | `server/services/spawn-mark.js` | Birth-record endpoint `/api/dreamfield/spawn`, once-per-key, optional signature verification. |
| Presence heartbeat | `server/services/field-presence.js` | `/api/dreamfield/presence` — ephemeral multiplayer discovery. |
| Helm camera + shells | `public/dreamfield1/field-helm.js` | Bearing, pitch, range, shell detection, local mark storage. |
| Dreamfield1 Crew | `public/dreamfield1/dreamfield1-crew.js` | Multiplayer chat, peer beacons, invite links. |
| XELA / amnesiac ship | `rnd/XELA-AMNESIAC-SHIP-GAME.md`, `public/dreamfield1/index.html` | A narrative lens: the ship is also seeking/witnessing the birth. |

---

## 3. New Gate Protocol (Server-Side)

### 3.1 New endpoint: `POST /api/dreamfield/gate/enter`

**Request body (signed or unsigned phase-1):**
```json
{
  "pub": "<base64 Ed25519 public key>",
  "name": "wt1...",
  "sig": "<base64 signature over 'gate-enter|{name}|{ts}'>",
  "ts": 1787650000000,
  "slot": "preferred-slot-id (optional)"
}
```

**Server logic:**
1. Verify freshness (`ts` within 5 minutes).
2. Call `identikey.verifySig(pub, 'gate-enter|' + name + '|' + ts, ts, sig)`.
3. Reject if `v.name !== name` (signature proves signer, not claimed name).
4. Look up existing `spawn-mark` for this `name`.
   - If found and `verified`, return the anchored spawn address and harness state.
   - If found but unverified, allow re-entry but offer to anchor (sign it now).
   - If not found, generate a new random spawn point and write a verified mark.
5. Allocate a **spatial address**: combine sector index (0–11 around the orbital ring), ring index (distance band), and a hash of the public key.
6. Return:
```json
{
  "ok": true,
  "name": "wt1abc...",
  "spawn": {
    "sector": 7,
    "ring": 2,
    "position": [x, y, z],
    "bearing": 0,
    "pitch": -15,
    "range": 108000,
    "address": "df1:gate:wt1abc:sector-7-ring-2",
    "signed": "<server countersignature>"
  },
  "harnessUrl": "/api/dreamfield/harness/...",
  "firstEntry": true
}
```

### 3.2 New endpoint: `GET /api/dreamfield/harness/:wt1`

**Authentication:** must present a fresh signature over `harness|{wt1}|{ts}` proving ownership of the name. Server verifies via `identikey.verifySig`.

**Returns the user’s private harness layer:**
```json
{
  "ok": true,
  "wt1": "wt1abc...",
  "spawn": { ... },
  "profile": { "displayName": "...", "avatar": "..." },
  "inventory": { "items": [...] },
  "ledger": [ { "at": "...", "event": "first-entry" }, ... ],
  "friends": [ "wt1friend..." ],
  "pendingInvites": []
}
```

**Safety rule:** this endpoint returns plaintext private data ONLY for the verified owner. No public read.

### 3.3 New endpoint: `POST /api/dreamfield/gate/anchor`

Let a user convert an unverified or re-entered spawn into a **permanent, signed spatial address**.
- Re-signs the existing mark with their own key.
- Server records `verified: true` and `gateAnchored: true`.
- After anchoring, the spawn address is immutable (current spawn-mark invariant).

---

## 4. Client-Side Gate Flow

### 4.1 Gate entry page (`/gate/` or `/dreamfield1/?gate=enter`)

1. Check `localStorage` for an existing IdentiKey.
   - If present, load it; offer "enter as {shortName}".
   - If absent, generate a new Ed25519 keypair and store only the private key locally; show the derived `wt1` name.
2. User clicks **Enter Dreamfield1**.
3. Client signs `gate-enter|{name}|{ts}` and POSTs to `/api/dreamfield/gate/enter`.
4. On success, store `__df1Me = name` and `__df1Spawn = spawn` in `localStorage` / `sessionStorage`.
5. Redirect to `/dreamfield1/?room=dreamfield1&spawn=address`.

### 4.2 Dreamfield1 spawn integration

Modify `public/dreamfield1/index.html` / `field-helm.js`:
- On load, read `?spawn=` or `localStorage.__df1Spawn`.
- If present, call a new `Gate.spawnAt(spawn)` helper that:
  - Sets camera position to the given point.
  - Orients the user toward Earth or the Moon.
  - Calls `FieldHelm.stamp()` to record the local birth mark.
- If no spawn is found, fall back to the default near-Earth spawn and show a "Visit the Gate" prompt.

### 4.3 Harness layer UI

A new panel, `df1-harness`, injected only when `__df1Me` is known:
- **Profile** — display name, avatar, IdentiKey short form.
- **Inventory** — items earned/gifted in the field.
- **Address book** — friend `wt1` names, pending invites, invite link copy.
- **Spawn history** — birth address, anchor status, last re-entry.
- **Account actions** — sign out (clear local key), export key phrase, delete harness data.

The panel is **personal-only**: server verifies the signature on every harness read/write.

---

## 5. Random Spawn Distribution

### 5.1 Orbital ring geometry

- Mean Earth–Moon distance: ~384,400 km.
- Gate spawn distance from Earth center: ~173,800 km (~108,000 miles), roughly the midpoint toward the Moon.
- 12 sectors around the Earth–Moon orbital plane, randomized within a sector.
- Small vertical jitter (±5,000 km) so spawns are not perfectly coplanar.

```js
function gateSpawn(nameHash) {
  const rng = seededRng(nameHash + Date.now());
  const sector = Math.floor(rng() * 12);
  const angle = (sector + rng()) * (Math.PI * 2 / 12);
  const distanceKm = 173800 + (rng() - 0.5) * 20000;
  const heightKm = (rng() - 0.5) * 10000;
  const unitsPerKm = 1 / 63.71; // existing field scale
  return {
    x: Math.cos(angle) * distanceKm * unitsPerKm,
    y: heightKm * unitsPerKm,
    z: Math.sin(angle) * distanceKm * unitsPerKm,
    sector, ring: 2,
    facing: 'earth' // or 'moon'
  };
}
```

### 5.2 Collision / uniqueness

- If a generated position is within 5,000 km of an existing verified spawn for another user, re-roll.
- This is a soft anti-collision, not a land-claim system.

---

## 6. Augmented Meta Data + Harness Schema

Each user record is stored server-side in `game-workspace/dreamfield-harness.json` or `DATA_DIR/dreamfield-harness.json`.

```json
{
  "wt1abc...": {
    "createdAt": "2026-08-24T10:00:00Z",
    "spawn": { "address": "df1:gate:wt1abc:sector-7-ring-2", "position": [...], "verified": true },
    "profile": { "displayName": "", "avatar": "", "bio": "" },
    "inventory": { "version": 1, "items": [] },
    "ledger": [],
    "social": { "friends": [], "blocked": [], "invites": [] },
    "prefs": { "spawnOnLogin": "last", "hud": "default" }
  }
}
```

All writes are signed and timestamped.

---

## 7. Multiplayer Onboarding Sign-In

1. User enters Gate → gets IdentiKey + spawn address.
2. Harness panel shows "share this address" or "invite a friend."
3. Invite = a signed token the recipient can POST to `/api/dreamfield/gate/invite`.
4. Friends appear in each other’s harness address book and as beacons in `dreamfield1-crew.js`.
5. Social state is **private per user**, not public feed.

---

## 8. Open Questions / Next Decisions

| Question | Recommendation |
|----------|----------------|
| Should unverified keys be allowed to enter? | Yes, but mark as `claimed`; anchor later. Matches existing spawn-mark invariant. |
| Should spawn addresses be public? | The address string can be public; the harness is private. |
| Should we use a separate key for server countersign? | Yes — create a Gate signing key pair stored in `DATA_DIR/gate-key.json`, public key exposed via `/api/dreamfield/gate/pubkey`. |
| Should we reuse existing `spawn-mark.js` or fork? | Reuse and extend: add optional `gate` metadata + `address` field. |
| Should the harness be a separate service file? | Yes: `server/services/dreamfield-harness.js`, mounted in `server/index.js`. |

---

## 9. Implementation Phases

### Phase 1 — Core Gate (this plan)
- [ ] Create `server/services/dreamfield-gate.js` with `/api/dreamfield/gate/enter`, `/anchor`, `/pubkey`.
- [ ] Create `server/services/dreamfield-harness.js` with signed `/api/dreamfield/harness/:wt1` read/write.
- [ ] Mount both in `server/index.js`.
- [ ] Add Gate signing key generation on first boot.
- [ ] Update `public/dreamfield1/field-helm.js` to read `?spawn=` / `__df1Spawn`.
- [ ] Add `public/dreamfield1/dreamfield1-gate.js` client helper.

### Phase 2 — Client Harness UI
- [ ] Build `df1-harness` panel (profile, inventory, friends, invites).
- [ ] Wire Identikey signing for harness requests.

### Phase 3 — Social Onboarding
- [ ] Friend invites via signed tokens.
- [ ] Beacon integration: show friends in `dreamfield1-crew.js` even across rooms.

### Phase 4 — Integration with XELA / Amnesiac Ship
- [ ] XELA witnesses the birth event: ship sends a Triangle message when a new spawn address is anchored.
- [ ] Optional: XELA escorts the new voyager toward Earth/Moon on first entry.

---

## 10. Files to Touch

- `server/index.js` — mount new services.
- `server/services/dreamfield-gate.js` — NEW.
- `server/services/dreamfield-harness.js` — NEW.
- `server/services/spawn-mark.js` — extend with gate address + verified anchor.
- `public/dreamfield1/index.html` — load gate helper.
- `public/dreamfield1/dreamfield1-gate.js` — NEW client module.
- `public/dreamfield1/field-helm.js` — consume spawn parameter.
- `public/farmforge/lib/identikey.js` — ensure `.mine()` and signing methods are available.
- `rnd/XELA-EMBODY-AND-JOURNEY.md` — note the gate→birth integration.

---

## Bottom Line

The GATE is the **birth canal** into Dreamfield1: a signed, random-but-addressable spawn on the Earth–Moon orbital line, bound to an IdentiKey, with a personal harness layer for identity, inventory, and social onboarding. It reuses the existing IdentiKey + spawn-mark + presence infrastructure and adds the minimum new surface needed to make first entry feel like a real event rather than a page load.

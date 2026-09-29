# Plan 20 — Dreamfield Upgrade Matrix (all 3 scapes)

**Drafted:** 2026-08-25 · **Executor:** Fable · **Directive:** merge all Plan 18 + 19 upgrades across /field/, /dreamfield1/, and a new /dreamfield3/ R&D sandbox.

---

## Completed inventory (Plans 18 & 19)

All server-side upgrades are live, verified, and healthy:

- **Plan 18** (9 phases): Gate, Harness, Social, Provenance, Forge prefs, Asset crossing, Device tiers, Cross-VPS Federation
- **Plan 19** (4 phases): VR controller+hand indicators, Council chat bar (`/api/brain` in-world), 16 MCP scape-tools, Harness-gated autonomous agent spawn

---

## Three dreamfields — scope

| | dreamfield `/field/` | dreamfield1 `/dreamfield1/` | dreamfield3 `/dreamfield3/` |
|---|---|---|---|
| **Role** | The sky commons — public VR globe | XELA's bridge — crew station + Gate | R&D sandbox — data streams + UX/UI experiments |
| **Plan 18 upgrades** | IdentiKey + harness auth via crew bridge | Full Gate entry + Helm Harness + XELA | Full Gate + Harness (signed) |
| **Plan 19 upgrades** | ✅ P1 scripts loaded, P2+Input mounts needed | ✅ P1+P2+P4 fully wired | **NEW** — all 4 phases fresh |

---

## Step 1 — Fix /field/ mounts (C1+C2+C3)

**Current state:** `input.js`, `inputcheck.js`, `controller-indicators.js`, `hand-indicators.js` scripts are loaded. `field-council.js` is NOT loaded.

**Changes:**
1. Load `field-council.js` script tag after field-audio
2. Mount Input + InputCheck + ControllerIndicators + HandIndicators inside `sessionstart`
3. Mount FieldCouncil after the WS join (same pattern as dreamfield1's field-crew.js)

**Files touched:**
- `public/field/index.html` — add 1 script tag + mount calls in boot block

---

## Step 2 — Dreamfield1 verify (already wired)

Dreamfield1 already has all scripts loaded and all mounts wired from Plan 19 P1+P2. The `field-crew.js` already mounts:
- Input + InputCheck + ControllerIndicators + HandIndicators on `sessionstart`
- FieldCouncil chat bar after WS send

**No changes needed.** ✅

---

## Step 3 — Build dreamfield3 R&D sandbox

Full working scape from scratch. Shares the Three.js globe core but wires every data stream and UX experiment.

**New files:**
```
public/dreamfield3/
  index.html           — minimal scaffold, fast-load, imports df3-*.js
  df3-streams.js       — live data fetchers (aircraft, vessels, quakes, radio)
  df3-sensors.js       — sensor palette post-process (NVG, FLIR, visible)
  df3-cockpit.js       — follow-cam: lock to tracked object, ride terrain
  df3-experiments.js   — voice HUD + camera projection + annotations
```

**Data streams to wire:**
- 🛩️ adsb.lol → aircraft markers on globe (lat/lon/alt → 3D sprite, heading, callsign)
- 🚢 AISStream → vessel markers (same pattern, slower update)
- 🌍 USGS earthquakes → GeoJSON fetch, 3D ring placements
- 📻 Radio Browser API → world stations with globe-fly-on-select tuner
- 🛰️ CelesTrak TLE → satellite catalog (already shared with field/df1 via field-orbits.js)

**UX/UI experiments:**
- Sensor palette toggle: NVG → FLIR → visible (Three.js post-processing stack — EffectComposer shader passes)
- Cockpit follow-cam: click an aircraft → camera locks to it, rides terrain, shows HUD strip (alt/speed/heading)
- Voice HUD: "show me flights overhead" → `/api/brain` with scene context → parse action → execute
- Public camera projection: fetch city camera API → textured quad at geo coords with gizmo calibration

---

## Step 4 — Verify all 3 scapes

```bash
node --check public/dreamfield3/*.js
npm run lint
./safe-restart.sh
curl -s http://127.0.0.1:3000/dreamfield3/ | head
curl -s http://127.0.0.1:3000/dreamfield1/ | head
curl -s http://127.0.0.1:3000/field/ | head
```

---

## Execution order

1. Draft plan → **DONE** ✅
2. Fix /field/ mounts → **2 patches (1 script tag + 1 mount block)**
3. Dreamfield1 → **no changes (verified complete)** ✅
4. Build dreamfield3 → **4 new JS files + 1 HTML (∼400 lines total)**
5. Verify → **lint + restart + curl all 3**

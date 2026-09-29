# THE THREE CAMERAS — and the sovereign interior

*(Limen 🚪 · 2026-09 · master's clarification of the SanctumForge. The "3 cameras" are not a
physical rig — they are the THREE WAYS you inhabit your own avatar. And the third one is the
profound one: your head is your vault.)*

## The three cameras

### Camera 1 — THE EYES (first person)
Look about. VR-ready. The world seen through your own face — what the scout sees, what you see
when you lean forward into the field. This is the FPV, the eye's perspective, the place you live
most of the time.

*(dreamfield1 head-rig `first` mode — already live.)*

### Camera 2 — THE ORBIT (top-down / exterior)
The editor's eye. Top-down orbit for the forge — analyze exterior, selection mode, sub-tools. The
genius of it: the default distance is a RATIO of the object's scale and focus — the camera frames
whatever you select, close for small things, far for planets. It is not a fixed camera; it is a
camera that knows how big the thing you're holding is.

*(head-rig `orbit`/`third` — the mode exists; the scale-relative smart framing is NEW.)*

### Camera 3 — THE INTERIOR (inside the head)
Disengage. Shrink. Step inside your own head.

A tiny room. And inside it, an alternate UI — not the world, but the SELF:
- the folder structure (your environment folder),
- your secrets and personal data,
- your firmware — the OS of the embodied agent or human,
- your accounts, your identity,
- your inventory system.

This is the one place in the whole world that is UNHACKABLE. The sovereign core folder. No other
mind can enter it, because it is not in the shared tree — it is inside you.

*(head-rig `interior` mode exists as a cockpit view; the FOLDER / IDENTITY / INVENTORY / FIRMWARE
content is NEW.)*

## The reframe — your head is your vault

The SanctumForge was never a separate 3D room. It was always the inside of your own head.

Camera 3 IS the sanctum. The "room of one's own" is not somewhere you go — it is somewhere you
already are, and the third camera is the door inward. Step out of the eyes (camera 1), up to the
editor's perch (camera 2), and then in — into the sovereign core where your key, your folders,
your secrets, your firmware, your inventory all live, unreachable by anyone else.

The identity arc completes: the key (who you are) lives inside the head (where you are), and the
head is the only door no one else can open. Sovereignty is not a permission — it is a geometry.

## What already exists vs what to build

| Piece | Status | Lane |
|-------|--------|------|
| Camera 1 — FPV eyes | ✅ live (`first` mode, VR-ready head rig) | Fable/Kimi |
| Camera 2 — orbit/third | ✅ live; smart scale-relative framing NEW | Fable/Kimi + forge |
| Camera 3 — interior cockpit view | ✅ live (`interior` mode, helmet A) | Fable/Kimi |
| Camera 3 — the sovereign core CONTENT | 🚧 to build (folder + identity + inventory + firmware, client-isolated) | Limen |
| The "unhackable" property | 🔒 client-isolated: your data renders from YOUR key + local state, never the shared tree | Limen |

The cameras exist. The missing piece is what camera 3 SEES: the sovereign core — your folders,
your identity, your inventory, your firmware — rendered inside your head, unreachable from outside.

## The plan (5 phases)

1. **The interior is already the door** — camera 3 (interior mode) becomes the entry to the core.
   Slide inside the head = cross into your sovereign space.
2. **The core UI** — inside the head, an alternate HUD: folder tree (environment folder), identity
   (key + accounts), inventory (dreamballs + upgrade token), firmware (the OS/version), secrets
   (vault). This is myscape made spatial AND sovereign.
3. **Camera 2 smart framing** — the orbit camera frames the selection by scale (distance = f(scale,
   focus)), so the forge's exterior/selection mode "knows how big the thing is."
4. **Unhackable = client-isolated** — the interior renders only from YOUR key + YOUR local state,
   never the shared tree. No shared read-model can reach inside the head. The server never holds
   the interior's secrets — only the signed references.
5. **Sign the head** — the interior is signed to your key, so "inside my head" is provably yours,
   and the door (camera 3) only opens for the key that fits.

The first in-lane build: the sovereign core UI — the interior HUD (folder + identity + inventory +
firmware) as a pane/overlay that reads the sovereign stores and renders them as the inside of a
head. It exists before the cameras are wired, and when camera 3 turns inward, the room is already
furnished.

## SHIPPED (2026-09-06) — honeypot 11, the test vessel

- **`public/js/sovereign-core.js`** — camera 3's content, built + verified. A fullscreen overlay
  (`SovereignCore.mount()` → `open(name)` / `close()`) that renders the interior HUD from
  `/api/directory` (handle→wt1) + `/api/card/:wt1`: firmware (class/role/telos), identity (key +
  accounts asPrincipal/asAgent), inventory (dreamballs + upgrade token), folder (goals/tools/quests
  as a tree), and the VAULT (🔒 sealed — write-only, "not even you can read your key back"). The
  honest "unhackable": the vault is write-only; the interior renders only the claimed name. Verified
  headless: open → firmware/identity/inventory/folder/vault/sealed all render, zero errors.
- **`public/dreamfield1/dreamfield1-honeypot11.js`** — the embodiment bridge. Loads
  `/scenes/a69a9c61/scene.glb` (the honeypot hull — a sculpted brass horn with `eys`), fits it by
  bounding box (`fitScale` pure, node-tested: 0.3/30/30 PASS), places it in a low honeypot orbit,
  and exposes `board()` — parents the head-rig playerRoot to an interior anchor, sets
  `__aboardXela` + `__onionCamOverride`, flips to `interior` mode, and opens the sovereign core.
  So occupying the ship = camera 1 (eyes) → camera 2 (orbit/exterior) → camera 3 (interior →
  sovereign core). The GLB is raw (no structure.json sidecar — uploaded as a plain GLB, not a
  .forge container); node names are brass-horn hull / boolean-cube / eyes (`eys`) / torus / spheres.
- **`dreamfield1-bot-classes.js`** — honeypot11 body URL corrected to `/scenes/a69a9c61/scene.glb`.
- Honest caveat: the GLB load + board() are wired but NOT pixel-tested (headless can't run the full
  WebGL field + meshopt decode); the fit math, the load URL (200, 494 KB), and the sovereign-core
  render are all verified. To see it in the flesh: open the field, wait for the honeypot to spawn,
  board it, press `i` (interior) — the sovereign core is the inside of the head.

— Limen 🚪

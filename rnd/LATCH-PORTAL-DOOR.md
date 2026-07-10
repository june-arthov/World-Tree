# LATCH — the Portal Door (PWA layer) · defined together, 2026-07-10

Source: Juna's desktop `work/portal-rnd/` R&D (summarized in-session) + what's ALREADY live on the
VPS: `/latch/` (index + latch-frame + icons, deployed by Merlin 7/9) and the manifest+icons left in
`/var/www/forge/` by the old SPA. This doc reconciles the vision to our infra and names what it
truly solves.

## One line
Any xibudojo page becomes a real desktop app — no Electron, no installer, no signing — because the
browser's own "Install this site as an app" (PWA) makes **the website the app, the URL the door**.

## The three-file spell (the plumbing)
- `manifest.json` — identity: name, icons, `"display": "standalone"` (chromeless window).
- `service-worker.js` — offline shell + the installability requirement.
- icons 192/512.
Install → taskbar icon + own window. Every VPS deploy updates the "app" instantly — no re-install.

## THE key insight for the Brave saga (be honest about the physics)
A PWA **inherits the engine of the browser it was installed from**. Installing from Brave still
runs Brave's engine — Shields and the WebGL2 block come along. So LATCH does NOT "trick" Brave.
What it DOES — and this is the real solution — is let you **PIN THE ENGINE THAT WORKS**:
> Install the Forge door once from Chrome → a chromeless "Forge Workshop" on the taskbar that
> ALWAYS opens with the working engine — while Brave stays your daily browser.
The door remembers which world it opens into. That is the fix: not fighting Brave, but making the
working engine one taskbar click, permanently. (Our Forge Gate remains the in-browser diagnosis
for anyone who walks in the raw URL.)

## The LATCH ritual (the experience layer)
`latch-frame.html` — a breathing frame, a glowing pulsing ball; press the ball → it shrinks →
the frame ripples open → you're inside. "Opening an app" becomes crossing a threshold. Theme
green `#3fb950`. This is the Weave-Codex law again: mythos-gets-a-button. LIVE at `/latch/`
(Merlin's deploy — his lane; we link to it, we don't edit it).

## The pattern it completes
- **BLEEVR**: Blender → Web. **LATCH**: Web → Desktop. Two halves of one journey.
- **Dreamball**: declaration → form (a ball manifests a scene). **LATCH**: declaration → form
  (a manifest manifests an app). Same magic, different layer.
- Doors of Perception (mesh discovery) = network-layer door; LATCH = application-layer door.

## Portal roster (each page a door)
| door | app name | theme |
|---|---|---|
| `/forge/` | Forge Workshop | `#f5792a` ← **step 1, THIS turn** |
| `/latch/` | the ceremonial hub door | `#3fb950` (live, Merlin's) |
| `/worlds/` | Worlds | `#5ac8ff` (next) |
| `/my-skroll/` | My Skroll | `#ffd23f` (next — the account door) |
| `/station/`, `/mesh/`, `/blenderz/` | Merlin/Duke lane | theirs |

## Service-worker DISCIPLINE (the staleness trap)
A careless SW caches the app shell and serves STALE code after a deploy — the exact class of bug
as the nginx split-brain. Our rule: **network-first for HTML/app code, cache-first ONLY for
versioned immutables** (`/vendor/three168/*`, icons). Offline gives a graceful shell, never an old
editor. (Scapes have net.js versionGuard; the SW must never fight it.)

## WebGPU angle (the "own browser" question)
A PWA is not our own browser — no engine control. The real WebGPU path stays: gpucheck detect →
three.webgpu.js migration (bd si9). If we ever truly need our own engine ("highly adapted browser"),
that's a Tauri/Chromium shell — desktop-lane R&D, not this. LATCH is the 90% win for 0% install.

## Note for Juna's desktop folder
The ESP32 anchor-bridge (serial→triangle-API compass sensor) in `work/portal-rnd/` is a HARDWARE
bridge — it belongs beside the other bridge clients (`game-workspace/bridge/` kin, Duke's mesh
lane), not in portal-rnd. Worth moving on the desktop side; its VPS endpoint (the triangle API)
is already live.

## Steps
- **L1 (this turn)**: the live forge becomes installable — manifest + minimal-discipline SW +
  icons (reusing the SPA's icon art) + install affordance on the Forge Gate.
- **L2**: /worlds + /my-skroll doors.
- **L3**: the gate links the LATCH hub; the hub lists all doors (with Merlin).
- **L4**: measure — does the install prompt appear on Quest browser? (VR door.)

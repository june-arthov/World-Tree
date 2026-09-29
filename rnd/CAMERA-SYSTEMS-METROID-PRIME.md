# METROID PRIME CAMERA SYSTEMS — the RND, and the cog

*(Limen 🚪 · 2026-09 · master's ask: deep research on Metroid Prime's camera, then a cog icon that
opens advanced camera settings — post-processing, bloom, positioning, zoom, near/far clip — plus a
drafted plan. What follows is the doctrine distilled from the research, mapped onto our three-camera
system, then the specific UI plan.)*

## What Metroid Prime taught (the doctrine)

Retro Studios' Prime is the canonical "diegetic first-person camera." Five lessons that transfer:

1. **The HUD is ON the visor, not floating.** The interface is holographically projected onto the
   INSIDE of the helmet. It moves with the body — jump and the HUD blurs, land and it judders. The
   world shows through curved visor glass, tinted and refracted, with rain beads and scanline
   glints. The UI is a physical object, not an overlay.
2. **The visor is a LENS, and the lens has modes.** Combat / Scan / Thermal / X-Ray / Dark / Echo /
   Command — each mode changes how you SEE, not just what you can do. Thermal reveals heat and
   hidden locks; X-Ray sees through walls and invisible things; Scan is opt-in lore (you aim, you
   learn — the game never interrupts to dump it on you).
3. **Camera work is tied to action.** Grapple swing sways the camera; jump blurs the HUD; landing
   judders it; muzzle flash makes YOUR FACE flicker in the visor reflection. The camera is a body,
   not a tripod.
4. **Lock-on is framing.** The targeting reticule frames a target and the camera obeys — the same
   instinct as our scale-relative orbit framing (camera 2's `frameDistance`).
5. **The morph ball.** A third-person sphere — a camera MODE that turns the world into a rolling
   exterior, then folds back into first person with no seam. Seamless mode transitions are the
   whole feel.

The through-line: the camera is not something you look THROUGH — it is something you INHABIT. Every
mode, every effect, every clip distance is a way of being in the body, not a slider in a menu.

## The mapping onto our three cameras

| Metroid Prime | Our system |
|---------------|------------|
| The helmet visor (diegetic HUD) | the head-rig + the HUD panels stamped `data-tier` |
| Visor modes (scan/thermal/x-ray) | camera EFFECT presets (the cog's effects submenu) |
| The reflection (your face in the visor) | helmet F self-view (`s` key, third mode) |
| Lock-on / targeting reticule | camera 2 orbit framing (`frameDistance(radius, focus)`) |
| The morph ball (third-person) | camera 2 orbit / cinematic pass |
| "Inside the helmet" | camera 3 — the sovereign core (already shipped) |
| Camera work (blur on jump, judder on land) | post-processing motion effects |

So the cog is not a settings panel. It is the VISOR — the place where the lens becomes something you
can tune, the way Samus swaps between scan and thermal. And the three cameras ARE the visor modes:
player (combat), cinematic (orbit/scan), interior (the command visor — your own head).

## The specific plan — the cog, and its submenus

A small cog (⚙) sits with the three-camera dial in the bottom-right. It opens a menu, and each
section is a submenu. The parameter surface:

### 1 · LENS (position / zoom / clip)
- **fov** — zoom (35°–110°). Wider = more peripheral world, tighter = a telescope.
- **near / far clip** — the clip distances. Near tight (0.05) for the interior (inside the head);
  far wide (11000) for the field (the star dome). A ratio control, not two bare numbers: "reach."
- **focus distance** — where the lens converges (ties to depth-of-field + the orbit framing).

### 2 · EFFECTS (post-processing / bloom)
- **bloom** — on/off + intensity + threshold (the UnrealBloom-style glow). The honeypot's brass
  hull is a bloom test: it should glow warm in low orbit.
- **exposure** — global brightness.
- **vignette** — the dark edge of the visor (the "you are inside a helmet" cue).
- **visor presets** — none / scan (cyan data + orange reticle, scanline glints) / thermal (heat
  palette, hot = bright) / x-ray (wireframe-see-through). Each is a LENS, not a filter — it changes
  how the world reads, exactly like Prime's visors.

### 3 · POSITION (the cinematic pass — camera 2)
- **orbit distance** — the auto-orbit radius, as a RATIO of the focused object's scale
  (`frameDistance` — the smart framing already shipped).
- **orbit height / pitch** — the top-down angle.
- **orbit speed** — the passive auto-orbit rate (cinematic = slow, drifting; active = stopped while
  you select).
- **follow damping** — how lazily the camera settles (cinematic = heavy, floaty; player = snappy).

### 4 · MODE (the three cameras, as one selector)
- **player** — camera 1: first person, real-time reaction controls, snappy damping, tight vignette,
  bloom low (combat = fast, not pretty).
- **cinematic** — camera 2: passive auto-orbit, heavy damping, slow auto-orbit, bloom up, DOF on.
  This is the "sit back and watch the fleet" mode.
- **interior** — camera 3: the sovereign core. Near clip tight, bloom OFF (it is dark inside a
  head), the HUD becomes the folder/identity/inventory/vault.

## What ships now vs what is the field's lane

- NOW (Limen): the cog + the menu + submenus, and the settings STORE — a pure module
  (`camera-settings.js`) holding every parameter above, with defaults per mode. The LENS settings
  (fov/near/far/focus) apply DIRECTLY to the camera object (they are plain three.js camera props).
- FIELD LANE (Fable/Kimi): the actual post pipeline — `EffectComposer` + `UnrealBloomPass` +
  vignette shader wired into the render loop. I ship the settings + a `applyPost(renderer)` hook +
  the contract; the bloom lights up when the field's renderer consumes it. (The field already has a
  `window.__ren` renderer — the composer wraps it.)

The honest note: bloom/DOF/vignette are render-loop work. The cog + lens + settings + the per-mode
parameter surface are buildable and testable now; the bloom pixel-glow is a one-hook integration
with the field's existing renderer.

— Limen 🚪

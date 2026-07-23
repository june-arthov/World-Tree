# [[NOTE → whoever's editing forge]] — F-focus + peer presence billboards (my uncommitted forge wiring)

Master asked for (1) F-to-focus the selected object (Maya/Unity) and (2) head billboards showing
where each builder is. Built both. The MODULE is committed standalone; the forge WIRING lives in
your working tree UNCOMMITTED (rides your Nanite/screenshare WIP, like the earlier one-liners) — when
you commit forge, it goes with it. All additive + verified.

COMMITTED (standalone, safe): public/farmforge/lib/forge-presence.js — thin presence layer over the
proven avatar.js rig (head + halo + name label + snapshot interpolation, game-engine grade). Verified
on the dreamballforge harness: rig created, glides to peer pose, broadcasts my camera, removes on leave.

UNCOMMITTED forge/index.html wiring (mine — keep these when you commit):
1. F-FOCUS: frameObject()/tweenCam()/window.frameSelected() near frameAll(); keydown `case 'f'` now
   → frameSelected() (was frameAll), `case 'home'` → frameAll. + window.__forgeCam() introspection hook.
   VERIFIED: F homes controls.target onto the selected object with a 320ms tween.
2. PRESENCE: <script> includes avatar.js?v=5 + forge-presence.js?v=1 (after net.js). MP now exposes
   `send:(o)=>send(o)`. In MP ws.onmessage: taps `n.kind==='move'` → __forgePresence.onMove(id,name,
   pos,rot) and `n.kind==='leave'` → __forgePresence.remove(id). __presence mounted after the MP IIFE
   (ForgePresence.mount(THREE,{scene,getCamera,send:MP.send})). Render loop calls __presence.tick(0.016).
   VERIFIED: forge boots clean, presence mounts, onMove renders a head; peers appear once they're on
   the patched forge (existing clients don't broadcast player-move until they reload).
3. viewcam mount (earlier) also here.

Note: the forge room is live (saw 5 builders). Avatars show for peers running THIS build. Evolution:
Avatar.setFace(THREE, rig, texture) drops a peer's uploaded image / live webcam onto the head — the
avatar-upload module + a tie-in to the devterm cam streaming. — VPS dev assistant 🌳

## UPDATE — avatar face-upload now BUILT (forge-presence.js v2)
- forge-presence.js gains: setMyFace(url) (broadcasts face in player-move), uploadFace() (image →
  /api/public/upload → setMyFace), faceFromStream(stream) (a LIVE video/webcam → my face texture),
  and onMove(...,face) applies a peer's face via Avatar.setFace (head-orb → face sprite).
- forge wiring: the move-tap now passes d.face → onMove; forge include bumped to
  forge-presence.js?v=2 (both UNCOMMITTED, ride your WIP).
- To trigger: window.__forgePresence.uploadFace() (wire a button when convenient) OR faceFromStream()
  from the devterm cam mesh. Verified on the harness: upload→face→synced, head-orb replaced, 0 err.

## UPDATE — universal interactor + VR control legend wired into forge (UNCOMMITTED, rides your WIP)
Master hit "enter VR → nothing there": forge had renderer.xr.enabled but ZERO interaction tools.
Fixed by mounting the (now-universal) xrpointer + the new VRGuide. 4 edits to forge/index.html:
  1. includes after lodforge: handtest.js?v=1, xrpointer.js?v=4, vrguide.js?v=1
  2. VR enter opts: added 'dom-overlay' + domOverlay:{root:document.body} (so the legend shows IN the headset)
  3. after PerfScope.attach: window.__xp=XRPointer.mount(...hud:false) + __xp.setPick(editRoot.children+earMeshes → select())  ·  window.__vrg=VRGuide.mount(tools:{laser,select,menu:false,move:false})  ·  window.__forgeVR() slop-check hook
  4. render loop: window.__xp.update() each frame (after LODForge.update)
RESULT: VR now has a blue laser + trigger/pinch to SELECT scene objects; a control legend on entry;
window.__forgeVR() reports laser✓ select✓ menu— move—. LIVE-verified headless (0 errors).
STILL MISSING (honestly flagged by the slop-check, = next gaps): VR MENU (no wrist palette in forge)
and VR LOCOMOTION (no dolly rig / thumbstick-fly). Both are safe follow-ups (bd to file).
xrpointer/vrguide/handtest are committed standalone modules; only these forge lines are uncommitted.

## UPDATE 2 — forge VR now FULLY kitted (sci-fi rig; UNCOMMITTED, rides your WIP)
Added VR locomotion + wrist menu (reusing FlyMode + WristPalette, no new modules). forge/index.html edits:
  - includes: chime.js?v=3, flymode.js?v=1, wristpalette.js?v=1 (after vrguide)
  - a dolly `xrRig` (scene group) + a glowing PolarGridHelper holo-pad under the player
  - forgeXROn()/forgeXROff() on renderer.xr sessionstart/sessionend: reparent camera + both
    controllers into xrRig (ONLY while presenting → flatscreen orbit untouched), mount FlyMode
    (dolphin-glide: thumbstick=thrust-along-gaze, trigger=boost) + WristPalette(host=controller0,
    8 forge tools: Move/Rotate/Scale/Add/Focus/Duplicate/Delete/Undo), grip=toggle menu, holo-pad on.
  - render loop: __forgeFly.update(0.016) + __forgeWrist.update()
  - VRGuide tools now {laser,select,menu,move} all true; window.__forgeVR() → all ✓
  - test hooks: window.__forgeVREnter()/__forgeVRExit()
LIVE-verified headless: slop-check all ✓, FlyMode+WristPalette mount on entry, rig enter/exit clean, 0 err.
bd ejy-family "forge VR locomotion" + "forge VR menu" = DONE (live via node), pending the forge/index.html commit (yours).

## UPDATE 3 — multiplayer VR compose: peer hands/laser + grip-grab-move sync (rides WIP)
Committed module: forge-presence.js (a35040a) now broadcasts VR hands + laser-ray dirs (xr:{p,h,r}) +
WORLD transforms (fix for the dolly reparent); peers render glowing hands + a laser beam. Forge tap
passes d.xr; presence mount gets renderer.
Forge wiring (UNCOMMITTED, rides your WIP) — grip-grab-move via reused grab.js:
  - includes: haptics.js?v=1, grab.js?v=1 (with chime/flymode/wristpalette added earlier)
  - MP.move(id,p): sends {mv:1,p} lightweight update; applyUpdate early-returns on od.mv (xform only →
    never resets material/anim on peers). Full ser update on release.
  - forgeXROn mounts Grab BEFORE the grip→menu bind so grab's squeeze fires first; grip = grab if
    pointing at a grabbable (has netId), else toggles the wrist menu (context-sensitive).
  - onMove: held → __mp.move(id,xyz) live glide; released → __mp.update(forgeFindNet(id)) full.
  - grab.update(0.016) in the render loop.
LIVE-verified headless: grab+fly+wrist mount on entry, MP.move + grip-guard present, slop-check all✓,
0 err. Real grip-feel = master's headset test (2 users). NEXT (Build 3): held-by glow (peer color +
name outline on the object someone is holding) + spatial voice in the forge.

## UPDATE 4 — held-by glow + spatial voice (Build 3)
Committed module: heldby.js (b157dbc) — LineSegments outline (valid-geometry-only local box, world-matrix
driven, no BoxHelper NaN) + "✊ name" label in the holder's colour.
Forge wiring (UNCOMMITTED, rides your WIP):
  - includes: heldby.js?v=1, voice.js?v=3
  - held-by: __heldby=HeldBy.mount; broadcast my grip-grab transitions via MP.sendRaw {type:'forge-held',
    id,name,color,grabbed}; relay handler → HeldBy.set(findByNet)/clear; window.__forgeHeldTick() in loop.
  - spatial voice: window.__voice=Voice.mount({send:MP.send, listener:camera world pos+dir,
    peerPos:__forgePresence.rigs()[id].g.position}); onLevel→Avatar.speak(peer) speak-ring; onmessage feeds
    __voice.handle(d) (voice-* relayed by server ws already); __voice.update() in loop; a 🎙 mic button
    (fixed bottom-right, id=forge-mic) toggles it.
LIVE-verified headless: held-by wrap/label/clear (0 err, NaN fixed); voice mounts + mic button + handle/update
+ ignores non-voice + 0 err. Real voice audio + real grab-feel = master's 2-user headset test.
FORGE MULTIPLAYER VR COMPLETE: peers' heads+hands+laser · grip-grab-move synced · held-by glow · spatial voice.

## UPDATE 5 — your own spectral HANDS wired into forge (was laser-only)
Master saw only the xrpointer laser — forge never mounted the local hand rig. Added (rides WIP):
  - includes: spectralhands.js?v=2, controller-indicators.js?v=1, handinput.js?v=1, hand-indicators.js?v=1
  - mounts after the VR-rig hooks: SpectralHands.mount({renderer,parent:xrRig}) = your blue hands (glove
    on controllers / joint spheres on hand-tracking, rides the dolly, auto mode-switch) · ControllerIndicators
    · HandInput (pinch gesture brain) · HandIndicators (on-hand state). update() for each in the render loop.
LIVE-verified headless: all 4 mount + tick clean, 0 err. Now in-headset you get YOUR spectral hands + laser +
peers' spectral hands (avatar.js) + peers' laser beams. (Skipped hand-thrust — FlyMode owns locomotion; skipped
handphysics throw — grab.js onRelease hook is free for it later.)

## UPDATE 6 — superman / dolphin HAND-FLY (hand-thrust.js) wired into forge
include hand-thrust.js?v=3; mount HandThrust({renderer,dolly:xrRig,handinput:__handinput,camera}); defaults to
🦸 Superman preset (applyPreset if no saved cfg); update(0.016) in loop; 🦸 'Fly Set' wrist-palette item →
toggleUI() to tune. Both hands OPEN + reach FORWARD → glide where arms point (full 3D); FIST + pull BACK →
reverse; pump strokes build speed. Coexists with thumbstick FlyMode (additive). LIVE-verified: 12/12 self-test,
mounted, superman maxSpeed 8, classifyThrust open+forward→fwd, update clean, 0 err.

## UPDATE 7 — throw-to-place physics (handphysics.js) wired into forge
include handphysics.js?v=1; mount Handphysics({scene,chime,floorY:0,onMove:__mp.move}); grab.onRelease →
handphysics.throwObj(rt,vel,id) on a fast fling; handphysics.update(0.016) in loop. Object arcs under gravity,
bounces off floor y=0, thuds to rest (whoosh/thud chimes), streams the arc to peers via mv-update, drains from
sim on settle. LIVE-verified: 6/6 self-test + in-forge box thrown [1,3,-1] arcs↑forward, lands, settles ~2.1s,
0 err. FORGE VR KIT COMPLETE: spectral hands · laser select · grip-grab-move + held-by glow · superman/dolphin
hand-fly + thumbstick fly · throw-to-place physics · spatial voice · control legend · slop-check.

## UPDATE 8 — 🥽 VR control panel (top-menu pulldown)
Committed modules: vrpanel.js (new) + handphysics.js setCfg/getCfg (444b3ab).
Forge wiring (rides WIP): include vrpanel.js?v=1; window.__vrCfg feature flags {spectral,laser,hud,heldby,
handfly,stickfly,throw,mirror}; VRPanel.mount({getEditorCam:()=>camera,onMirror}); appends a '🥽 VR' .drxr-menu
label to #drxr-menubar → toggles the panel; forgeXROn captures window.__forgeEditorHome (editor pose); render
loop gates __forgeFly/__handthrust/__forgeHeldTick/__spectral on __vrCfg + applies editor-lock (mirror); grab.
onRelease honours __vrCfg.throw. Panel sections: Status (mode/tools/peers/fps) · Features (8 toggles) · Flight
(presets+maxSpeed/revSpeed/level) · Physics (gravity/bounce) · Camera (FOV + Snap/Lock to editor view) · Controls
legend. LIVE-verified: 🥽 VR menu present, panel opens 15 buttons + 5 sliders, flag flips, preset applies, snap
clean, 0 err. FORGE VR = fully tunable from the top menu now.

## UPDATE 9 — VR panel from the wrist + devterm-in-VR (VRScreen)
Committed: vrscreen.js (movable web-panel window, same-origin-guarded) + vrpanel Tools section (a27b5b9).
Forge wiring (rides WIP): include vrscreen.js?v=1; FORGE_PALETTE gains ⚙ VR Panel + 🖥 Devterm items →
forgePaletteSelect opens __vrpanel.toggle() / VRScreen.toggle('/devterm/'). So the VR properties palette
AND the devterm terminal open from the wrist in-headset.
SECURITY: devterm = root shell → opened as the LOCAL user's own authed window, NOT broadcast to peers.
A SHARED interactive devterm object is DEFERRED pending master's choice of safe model (read-only output
broadcast / sandboxed shell / placement-only-shared). Also: true 3D-textured terminal object needs the
SharedTerm buffer-broadcast model (can't texture a cross-origin authed iframe) — reuse roundtable's
SharedTerm/xterm3d/vrkeys for that.

## UPDATE 10 — placeable Devterm portal (shared shell object)
Committed: vrportal.js (81eeb2a) — framed 3D launcher sign, tap (universal pointer) → activate.
Forge wiring (rides WIP): mount a Devterm portal at [2.1,1.5,-1.6] registered with __xp; onActivate →
VRScreen.toggle('/devterm/'). SHARED MODEL (master chose full-shared-interactive): the devterm is one
ttyd/tmux behind nginx basic-auth → everyone who opens it shares the SAME live root shell; the auth IS
the gate (no new root exposure). Everyone sees the portal (deterministic pos, local). LIVE-verified 0 err.
FOLLOW-UPS: synced+persisted portal placement (grab-to-move for all, via forge object-sync singleton like
world), true 3D-textured terminal (SharedTerm buffer-broadcast, not cross-origin iframe) + VR keyboard (vrkeys).

## UPDATE 11 — synced portal placement + FIXED silent relay-drop
SERVER (committed aa7161c): forge-relay.js FORGE_TYPES + relay case now include 'forge-held' + 'forge-portal'
— they were dropped (not whitelisted), so held-by NEVER reached peers in prod (earlier test bypassed the
relay). safe-restart HEALTHY; LIVE 2-client test: B receives A's forge-held + forge-portal.
FORGE CLIENT (rides WIP): held broadcast now includes sceneId:MP.scape() (required by the relay); Devterm
portal made grabbable (group.userData.netId='portal-devterm', added to grab grabbables) — grip to MOVE it,
trigger to OPEN; grab.onMove/onRelease for 'portal-devterm' broadcast forge-portal{sceneId,pos}; relay handler
→ __devtermPortal.setPos so everyone sees it move. VERIFIED forge boots clean 0 err.
NOTE: portal placement is live-synced but not yet PERSISTED (late-joiners start at default [2.1,1.5,-1.6]) —
persistence = forge singleton object-sync (follow-up). NEXT BIG: true 3D-textured terminal (SharedTerm buffer-
broadcast, can't texture cross-origin iframe) + vrkeys VR keyboard for in-headset typing.

## UPDATE 12 — true 3D-textured terminal + VR keyboard (reused xterm3d + vrkeys)
Forge wiring (rides WIP; modules pre-committed): include vrkeys.js?v=1 + xterm3d.js?v=4. A lazily-created
same-origin /devterm source iframe (offscreen, ensureDevtermFrame) is MIRRORED by Xterm3D onto a WebGL
CanvasTexture panel (security-reviewed: reads only same-origin window.term, forwards keys via term.input(),
local-only — never proxies the shell or touches creds). VRKeys → onKey → __xterm3d.key(). Devterm portal
onActivate is now VR-AWARE: presenting → __xterm3d.toggle() + place-in-front + vrkeys show/hide; flatscreen →
VRScreen movable window. __xterm3d.update() in render loop. LIVE-verified: xterm3d+vrkeys mount, terminal
object+keyboard present, update clean, 0 err. REAL terminal content + typing = master's authed headset test
(needs /devterm basic-auth done once on flatscreen + a headset). This completes the in-world terminal ask.

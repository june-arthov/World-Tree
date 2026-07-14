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

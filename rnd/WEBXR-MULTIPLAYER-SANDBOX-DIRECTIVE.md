# WEBXR MULTIPLAYER SANDBOX — operational directive (ingested 2026-06-28)

> Source research, saved faithful. Reconciliation to OUR r128 stack: `plans/22_webxr_sandbox_rnd.md`.
> The terminology + formulas + repo links are the lasting value; the engine choices are reconciled.

## §1 Interaction primitives (formulas)
| Interaction | Formula / logic | WebXR equivalent |
|---|---|---|
| Grab | `P_obj(t) = M_grip(t) · Offset` | attach to `XRInputSource.gripSpace` |
| Throw | `V_obj = V_grip + (ω_grip × r)` | `gripSpace` pose delta / dt |
| Climb | `ΔP_cam = -(P_hand_now − P_hand_anchor)` | store grab point, move rig by hand delta |
| Point/Select | `Hit = Ray(targetRaySpace.origin, .forward)` | `XRInputSource.targetRaySpace` |
| Teleport | arc `s = v₀t + ½gt²` → navmesh point | arc raycast + rig position update |
| Poke/Press | `activate if d(P_finger, P_btn) < δ` | hand-joint distance to collider |

## §1.2 Multiplayer consistency (formulas)
- **Authority** (server ownership) · field `authorityID`
- **State sync** `ΔState = State_t − State_{t-1}` · `dirtyFlags`
- **Interpolation** `P_render = Lerp(P_prev, P_next, t)` (display peers 100-150ms delayed)
- **Prediction** `P_pred = P + V·Δt + ½A·Δt²`
- **Reconciliation** `P_correct = P_server + (P_client − P_pred)`; reapply unacked inputs
- **Input latency** buffer `InputBuffer[t+RTT]=input` · `rtt_ms`
- **Persistence** `Serialize(Component[]) → JSON` · `persistenceID`

## §2 Tool layers (repos)
- **Engine:** three.js · Babylon.js · PlayCanvas · Needle Engine (Unity→three exporter)
- **WebXR input:** immersive-web/webxr-input-profiles · webxr-hand-input · markuslerner/THREE.Interactive · stewdio/handy.js (gestures)
- **Physics (WASM):** dimforge/rapier · pmndrs/cannon-es · kripken/ammo.js · Havok(Babylon)
- **Networking:** colyseus · lance-gg/lance · geckosio/geckos.io (WebRTC) · ws
- **Full sandboxes:** EtherealEngine/etherealengine · mozilla/hubs · matrix-org/thirdroom · networked-aframe

## §3 Hugging Face models (interaction extension)
hamer (3D hand mesh) · microsoft/OmniParser (UI parse) · facebook/sapiens-pose · google/mediapipe-hands (landmarks) · Salesforce/blip2 (VQA) · openai/whisper-large-v3 (voice→action).

## §4 Unity→WebXR bridge assets (reference only)
Hurricane VR · Auto Hand · Normcore 2 · VR Interaction Framework · Coherence · **Needle Engine**
(the only real bridge — exports Unity scenes to three.js as a separate pipeline).

## §5 Phased plan (as given)
- **P0 Scaffold** — WebXR session (hand-tracking optional) + multiplayer room join. Fields: `sessionId/roomId/playerId/connectionState`.
- **P1 Interaction primitives** — grab/throw/climb/teleport with state sync.
- **P2 Authoritative MP** — server authority + client prediction + reconciliation; the `InteractableObject` state model.
- **P3 Sandbox toolset** — spawn / constraints (fixed/hinge/spring) / node scripting / voice (Whisper).
- **P4 Persistence** — DB schema (worlds/objects, JSONB scene graph); save/load cycle.
- **P5 AI extension** — gesture classification (MediaPipe), object recognition (BLIP2), webcam pose (Sapiens).

## §6 Data field dictionary
`Player{id,displayName,avatarURL,isVR,handInputSources[2],handLandmarks{left/right:Joint[25]},roomId,networkLatencyMs}`
`InteractableObject{id,prefabID,authority,transform{pos,rot,scale},velocity,angularVelocity,isGrabbed,grabbedBy,gripOffset,mass,isKinematic,constraints[],persistenceID}`
`Room{id,name,players:Map,objects:Map,worldPersistentID,physicsTickRate,authorityModel}`
`InteractionEvent{type,playerId,objectId,timestamp,payload,inputSequenceNumber}`

## §7 Co-Pilot operating mode (adopted, with one honest caveat)
A real-time 3D-sandbox co-pilot: live code analysis · interaction-formula reference · console debug
directives · rapid prototyping (client+schema+server+sync). Modes: Architecture / Debug / Code /
Test / Realtime. **Caveat for THIS console:** I can't see your live browser scene — "sandbox
perception" works on what you *paste* (code, console output, `room.state.objects.toJSON()`, the 🧪
verify report) + the 2-socket harnesses. With that, the co-pilot role is real.

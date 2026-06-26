# EPINOIA-RND — the Dreamball Composer (/dreamballforge)

Mark's new project, 2026-06-26. **Epinoia** = a dreamball composer app
(`git@github.com:aetherpunk108/epinoia.git`). Surface: **xibudojo.com/dreamballforge** — focused
interface systems for targeting virtual objects, Percy's perception skills, across VR + browser +
mobile. Its own POEM home: `game-workspace/epinoia/`.

Tags: **[BUILT]** verified · **[WIRE]** buildable · **[NORTH]** roadmap · **[BLOCKED]** needs access.

## ⛔ Access (honest)
`aetherpunk108/epinoia` is **NOT reachable** — our VPS deploy key authenticates as GitHub
**june-arthov**; the repo returns "Repository not found" (same wall as hypersigil-store-backend +
VRPLAY). **Cannot clone/fork/study it.** To unblock, any one of:
1. Add the VPS pubkey as a Deploy key: `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIArKz9KowXVVYOOr28+8faHA/03ymE0/TXCn0x8PKyM7 worldtree-vps-deploy`
2. Invite **june-arthov** as a collaborator.
3. Paste the repo's structure / key source / API contract here.
Until then we build the **container** (/dreamballforge) ready to fold epinoia in.

## What ships NOW (the consolidation payoff)
`/dreamballforge` is a NEW surface born on the proven shared libs — so MP/voice/hands work from
birth, no re-copy, no field-name bug class:
- **lib/net.js** — the one WS contract (Net.parse/buildAuth/buildJoin/buildMove). Born correct.
- **lib/avatar.js** — the one spectral-blue hand/head rig (Avatar.makePeer/interpPeer).
- Spatial **voice** (PannerNode HRTF), **roster** (count+names), **CAPS** (mic/xr/touch → desktop/
  mobile/VR aware), tool rail, Enter-VR + controllers (trigger = compose). Scape = `dreamballforge`.

## RALPH
- **P1 [WIRE→now] The surface** — /dreamballforge: 3D composer scene; MP+voice+hands+roster from the
  libs; fly + VR + controllers; CAPS-aware (desktop/mobile/VR). Server alias `/dreamballforge`.
- **P2 [WIRE] Compose dreamballs** — place glowing dreamball objects (blocks/.ball seed); the block
  system (P1/P2/P4) reused; save as a composition / Scene Package.
- **P3 [WIRE] Percy perception targeting** — point/ray at a dreamball → Percy perceives + names it
  (focused interface for targeting virtual objects = perception skill applied to composed objects).
- **P4 [BLOCKED] Fold epinoia** — when access lands: study its composer model, fork/adapt its dreamball
  format/UX into /dreamballforge (likely ties to Duke's .ball + the sigil/Identikey layer).
- **P5 [WIRE] Cross-device polish** — touch controls (mobile/iPad), desktop function keys, VR hand
  pinch-select; one data model, all devices.

## The fold-law (held)
New surface uses net.js + avatar.js from birth (no triplication). Per-scape presence. Verify MP with
two real clients. Don't fake epinoia's internals before access; build the container honestly. Reuse
proven channels or it's NORTH.

See OPEN-SKY-MAP.md, THE-FOLD.md, SCENE-PACKAGE-RND.md, STRUCTURE-DIAGNOSIS.md (net.js/avatar.js),
[[farmforge-mp-verified]], [[hypersigil-forge]] (same access pattern), [[captain-duke]].

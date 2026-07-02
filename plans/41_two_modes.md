# 41 — TWO MODES — free entry (look·hear·learn) vs signed-in (dev tools)

> Mark: *"blend the security layers back in, with 2 modes — free entry but can't do much but look,
> hear and learn; when signed in, we have dev tools."*
> Two layers: a friendly CLIENT capability gate (the felt experience) + the AUTHORITATIVE server
> gate (the real boundary). Preserves everything we shipped for guests that is look/hear/learn/play.

## The two modes
- **👁 GUEST (free entry):** move · look · hear (spatial voice) · learn (read wishes, inspect,
  watch the wish-wall) · chat · react (emoticons) · make a wish · travel doors · receive/find a
  Dream Seed (the easter-egg joy) · appear on the Golden Thread. **Cannot author shared structure.**
- **🔧 MEMBER (a vps_token is present):** all of the above + the dev tools — drop/gift seeds, place &
  reposition portals, plant nodes, edit, media walls, the terminal, blend scenes.

## Layer 1 — client capability (SHIPPED)
`lib/modes.js`: reads the session token → mode; a centered badge ("👁 Guest · look·hear·learn" /
"🔧 Member · dev tools on"); `can(action)`; `gateTools(container, buildList)` locks the build buttons
for guests (🔒 + a sign-in nudge that opens the home page); `lockIds([...])` locks build affordances
by id (e.g. the portal-place button). Wired into all 6 social scapes with a per-scape build-lock set.
Look/hear/learn tools stay open. Pure modeFromToken/guestCan/isBuildTool self-tested 13/13.

## Layer 2 — authoritative server gate (SHIPPED)
`server/ws/handler.js`: the guest branch now also gates `room-object-sync` by object KIND —
`GUEST_OBJECT_KINDS = { feedevt, eggdone, skynode }`. Guests may emit only the ephemeral-social
kinds (the Golden Thread feed + egg-found tombstones) and `skynode` (the SkyGraph open co-edit
sandbox, data-only — Mark's share-first tool). Authoring kinds (portal · seed · node · wire ·
wallitem · wishball · blendscene · radio · lightnode …) are silently dropped for guests. HTTP wish/
react/helpers endpoints stay guest-reachable (making a wish + reacting are participation, not
structure). Presence/voice/chat/claim/dream-transfer stay guest-OK (look/hear/learn/play).

**Why this split:** the client badge is the friendly hint (a crafted client can lie); the server
kind-gate is the truth. Together = real two-mode security that still welcomes a guest to explore.

## Verify (done)
modes 13/13 · safe-restart HEALTHY 200 · 3-socket proof (guest feedevt broadcasts; guest portal +
seed REJECTED) · comm-tests 9/9 (object-sync plumbing re-proven on the guest-legal `skynode` kind) ·
gate 92/0 · slop clean · eyecheck all 6 PASS. `web/` untouched.

## Later (WW/DE tie-ins)
- guest→member upgrade in-session (re-badge without reload) · a "sign in to build" call-to-action on
  the first locked-tool tap that deep-links the real login · per-kind guest allowlist surfaced in the
  Weave Codex as canon.

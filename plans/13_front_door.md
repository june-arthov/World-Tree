# 13 — THE FRONT DOOR (onboarding · identity · share)

**Phase #2 of the goal** (*publish a multiplayer VR metaverse to community*). The tech is strong;
the **arrival** is thin. This phase turns "amazing demo" into "thing people use + invite friends to."
Build AFTER the verification pass (plan: prove the meeting first — don't build the door onto an
unproven room).

## The dream
**Arrive → be someone → bring friends.** A stranger lands, understands in 5 seconds, enters as a
guest *or* signs in, becomes a named/avatared presence, and can share one link that drops a friend
into the **same** space beside them. Free, open-sky, every device.

## ═══ GROUNDED — the pieces are all real, just disconnected ═══
- **Identity (real, partial).** Supabase auth (Google sign-in) in `public/index.html` → sets
  `localStorage.vps_token` + `vps_user` (name/email). The scapes already read `vps_user`/`ff_name`
  for the display name, and fall back to a guest name box. **Gap:** logged-in users mostly still
  hit the scape WS as *guest* (`password:'worldtree'`) instead of authing with their `vps_token`,
  so the account identity doesn't fully carry in.
- **The door (real, split).** `/start` is a clean shareable card hub (dojo/egg/ballroom/farm/
  dreamballforge/…). `index.html` is the login-critical landing. **Gap:** they're two front doors,
  not one (the DREAMBALL-LOOP cornerstone: unify ground + product).
- **Meeting (real).** Every scape joins ONE room (`world-tree-dojo`), so two people who open the
  **same scape URL already meet** — verified cold (chat + block-sync round-trip). Sharing a link
  *already works*; it's just not surfaced as an obvious affordance.
- **Nav (real).** World-doors in `/egg` walk between scapes; `/ballroom` walk-through doors too.
- **Persona (partial).** `lib/avatar.js` carries name labels + spectral hands; no avatar *choice* yet.

## ⏭ The ralph plan (small, ordered, each verifiable)
- **FD1 — Identity continuity.** Scapes prefer `vps_token` WS auth + real `vps_user` name when
  logged in; clean guest name box otherwise. *(cold-verifiable: logged-in name appears in roster;
  guest still works.)*
- **FD2 — One front door.** Make `/start` the canonical entry: a 5-second hero ("what is this"),
  a clear **Enter as guest** vs **Sign in** fork, then route into the scapes. Cross-link
  `index.html` login ⟷ `/start`. *(no rewrite of the proven login — link + route only.)*
- **FD3 — Invite/share.** A **📨 Invite** affordance in every scape (reuse the shared lib pattern)
  → copies the scape link (later: a session/room code so a friend group lands together, beyond the
  default shared room). *(cold-verifiable: clipboard + the link opens the same scape.)*
- **FD4 — Persona choice.** Name + a simple avatar identity (color/emoji/eyes) persisted in
  localStorage, carried by the `avatar.js` rig + label. *(overlaps `05_persona_avatar`.)*
- **FD5 — Publish polish.** OpenGraph/meta tags so shared links preview nicely; mobile-first
  landing; link the Open-Sky manifesto (plan 08). *(the "ready for community" pass.)*

## The law it must hold
Free / no pay-gate (plan 08) · one shared contract (net.js) · guest path always works (don't lock
the open sky behind login) · verify the meeting with two clients before building the door on it ·
don't touch `web/` (the separate human-owned stack) · don't rewrite the proven Supabase login —
extend + route around it.

Scrolls: `DREAMBALL-LOOP.md` (GROUND/DOOR/ACCOUNT cornerstones), `08_open_sky_manifesto`,
`05_persona_avatar`, `public/{index.html, start/index.html}`, `lib/{net,avatar}.js`.

# 14 — TEAM ASSEMBLE (tools · protocols · skills)

The group is not yet gathered. Before the meeting can happen, the team has to *converge* —
across devices, time zones, and drop-prone phones. This plan is the **assembly layer**: how a
scattered crew becomes a present circle, and hears + sees each other arrive.

## The dream
A teammate opens a link and the others **know** — a beep, a name, a count ticking toward quorum.
One person can **call the team** and everyone hears the rally. The crew gathers in a staging
space, does a ready-check, then enters the meeting together. Assembly is a ritual with sound,
sight, and a clear "we are all here."

## ═══ GROUNDED — what's already built for assembly ═══
- **Presence chime (NEW, this phase).** `lib/chime.js` — a rising beep when a dreamer arrives,
  a falling one when they leave, wired into every scape's join/leave (+ a "X arrived" toast).
  You *hear* the group forming without staring at the roster. (The exact ask in this phase.)
- **📣 Summon the team (NEW).** In the 🌀 Worlds menu — broadcasts a cross-scape rally; everyone
  hears `Chime.summon()` + an "X calls the team — assemble!" banner. Piggybacks the proven
  room-chat control channel (no server change). Round-trip verified cold.
- **Live population (doors.js).** 👥 counts per world — see where everyone is gathering.
- **8-person quorum (verify.js).** The 🧪 panel shows `N / 8` and greens at the minimum pass.
- **📨 Invite (invite.js).** One tap to share the exact link (Web Share / clipboard).
- **🫂 Bring everyone (doors.js).** Travel together once gathered.
- **Roster + names (avatar.js / net.js).** Who's here, by real name, every device.
- **Capacity.** Per-IP 24 + room 64 — a real crew (5 + testers) fits, shared-wifi safe.

## ⏭ The ralph plan (assembly protocol — small, ordered)
- **TA1 — Roll-call / ready-check.** A 🙋 "ready?" broadcast; each member taps ✅; a tally shows
  "5/8 ready" so a lead knows when to begin. (room-chat control, like summon.)
- **TA2 — Staging lobby.** A lightweight `/lobby` (or a pre-enter veil) where the crew gathers,
  sees the count + chime, and everyone clicks **Enter together** at quorum (uses 🫂 follow).
- **TA3 — Scheduled assembly.** A shared "next gather: <time>" beacon (POST to a small endpoint /
  composition-style store) so async teammates know when to show. Optional calendar/ICS link.
- **TA4 — Presence beacon / "who's online".** A heartbeat so even outside a scape you can see
  teammates online (extend the roster cross-scape; doors already counts in-room).
- **TA5 — Mute/Do-not-disturb + sound prefs.** `Chime.setMuted()` already exists — add a UI
  toggle + per-user volume so the beeps serve, never annoy.
- **TA6 — Roles & skills (the Academy spine).** Map `XIBU-ACADEMY` ranks (cadet→scout→guardian→
  captain→sifu) to assembly roles: who can summon, who leads a ready-check, who hosts. Skills =
  the verbs each rank unlocks. Ties assembly into the progression system.

## Protocols (the rules of gathering)
- **One rally channel** — summon/roll-call/follow all ride the proven room-chat control prefix;
  one place, never a new server verb unless required.
- **Sound is opt-out, gentle** — arrival/leave/summon only; never a loop; respect `setMuted`.
- **Quorum before action** — the lead waits for `N/target` before "enter together."
- **Guest path always works** — assembly never requires login (open-sky law, plan 08/13).
- **Verify the gather with real people** — the 8-person 🧪 pass is the proof assembly worked.

## Skills (what each member can do)
Invite · Summon · Ready-check · Bring-everyone · Run the 🧪 verify · Host (lead the sequence).
These are the cadet→captain ladder of the meeting (plan 06 / XIBU-ACADEMY).

Scrolls: `lib/{chime,doors,verify,invite,avatar,net}.js`, `06_academy_ranking_20_layers`,
`13_front_door`, `08_open_sky_manifesto`, `XIBU-ACADEMY.md`.

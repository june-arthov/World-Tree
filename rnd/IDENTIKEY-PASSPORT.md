# 🪪 THE IDENTIKEY PASSPORT — a profile card for every dreamer
*(2026-07-09 · Mark's R&D ask · a passport keyed to the sovereign IdentiKey, with stats, image,
edit mode, presence, who-did-what, friends, achievements, roles)*

## The idea
Every dreamer (and agent) carries a **passport** — a profile card bound to their sovereign
**IdentiKey** (`wt1…`, the Ed25519 keypair we shipped in LM1). Not a login row in a database — a
card the key OWNS and signs. It shows who you are, what you can do, what you've done, and who
you're bonded to. Your icon marks you in a room; your stats grow as you build; your rank is your
belt. It rides identity we already have and data we already collect — this is assembly, not
invention.

## What it's built FROM (already shipped — the passport is a projection)
- **Identity** → `identikey.js` + `/api/identikey` — the `wt1…` name IS the passport id; the card
  is signed by the key, so it's provably yours and no one can forge it.
- **Rank & achievements** → `ranks.js` — belt (Cadet→Scout→Guardian→Captain→Sifu) + realm
  medallions. The passport's "class" and "badges" already exist and are computed from quests done.
- **Roles** → `team-roster` memory (Juna/Mark/Fred/Duke/Shae) — the human role line.
- **Who-did-what** → the K3 event log + the World-API `world-act` ledger (who/why per mutation) +
  quest press journal (who pressed what, when). The passport's "deeds" are queryable already.
- **Presence (who's in a room)** → net.js/avatar.js peer presence + the voice speak-ring; the
  passport's icon is the avatar head + name label already rendered per peer.
- **Kind hands / tributaries** → the Book of Kind Hands + plan-66 tributary flows (attention/
  care/craft/presence) — the passport's "contribution stats".
- **Friend connections** → NEW (the one genuinely new store) — mutual, consent-gated bonds
  (rides the K5 consent-primitive shape: opt-in both ways, like Sky's ladder).

## THE CARD (what a passport shows)
- 🪪 icon/portrait (image loader — upload or generate) + display name + `wt1…` short handle
- 🎖 belt/rank + realm medallions (from ranks.js)
- 🎭 role line (from the roster; editable) + a one-line bio
- 📊 stats: rings granted, wishes planted, skills cast, quests walked, kind-hands given — all
  derived from existing ledgers, no new counting
- 🤝 friends (mutual bonds) + who-you've-built-with (co-action / forge co-authors)
- ⏱ last seen + which scape (presence) · ✍ EDIT MODE (only the key-holder can edit their own card,
  proven by a signed request — the same announce-verify path as LM1)

## THE PHASES (bd)
- **PP1 — the passport store + read card.** `GET /api/passport/:name` projects a card from the
  IdentiKey binding + ranks + ledgers (read-model, no new data). `POST /api/passport` (signed by
  the key, verified like /api/identikey/announce) sets the editable bits (portrait url, bio, role,
  display name). Public-read, owner-signed-write.
- **PP2 — the card UI + edit mode.** A `passport.js` lib: render the card (theme tokens), image
  loader (upload → assetUrl, or paste a URL), edit mode gated to the key-holder. Mounts from the
  avatar name-label click ("tap a dreamer → see their passport").
- **PP3 — presence + who-did-what on the card.** Wire the card's "last seen / in scape" from
  presence and its "deeds" feed from the event log + world-act ledger + quest presses.
- **PP4 — friend connections (the new store).** Mutual, consent-gated bonds (both sign): request →
  accept, stored as signed edges. Rides the K5 consent shape; a block is local-immediate. Friends
  show on the card + could tint presence ("a friend is in this scape").
- **PP5 — the room roster from passports.** The in-room "who's here" panel shows passport icons +
  ranks instead of bare names; hovering a peer shows their card. Ties presence → identity → deeds.
- **PP6 — cross-world passport (Duke bridge).** The passport is the browser face of the same
  identity Duke's mesh uses (`/users/{pubkey}`); a `wt1…` passport could be recognized on his mesh
  and vice-versa — one card, both worlds. (Depends on the LM Duke handshake.)

## The law
The passport is OWNED by the key, not granted by a server. It PROJECTS data we already keep
(ranks, ledgers, presence) — the only new store is friendships, and those are mutual + consent-
gated. Edit-your-own-card is a signed request (LM1 verify path); no one edits another's passport.
Anonymous is still a right (plan-56/Duke custody spectrum) — a passport is an upgrade you choose,
never a gate on the door.

# SKROLLS as a community notice board — friend addresses, loadable skills, tool-aware forge

*devterm · 2026-08-14 · master's ask, phased. "It's like a public community notice board — for help, etc."*

The library at `/skrolls/` started as a shelf of build packages. Master's framing widens it: **a public
community notice board** — post for help, offer a skill, share a package — with **friend addresses** for a
crew's private corner, a **personal skills loadout**, and a **forge that surfaces the tools a given skroll
actually needs**. This RnD plans that, cheapest phase first, each useful alone.

---

## What already exists (build on it, do not rebuild)

| piece | state |
|---|---|
| the library + compiler | ✅ `/skrolls/` — browse / read+copy / forge, `server/services/skrolls.js` |
| the skroll shape | `{id, title, category, glyph, tagline, sections[], author}` — extend, don't replace |
| **friend-address derivation** | ✅ `public/farmforge/lib/friendcode.js` — deterministic 12-digit address from a shared key, tested |
| identity | IdentiKey (`wt1…`), signs the bus and forge mints — the natural owner of a loadout |
| the signed bus | `/api/triangle` — how a notice can ping a person who can help |

---

## The security model, fixed up front so no phase fudges it

- A **NUMBER (friend address) is a doorway**, not a lock — deterministic from the key, so anyone shown it
  can reach the space. Share it to invite; it is not secret.
- A **KEY (the shared phrase) is the secret** — it derives the address and, in SK4, decrypts the content.
- A friend address alone gives **discovery, not confidentiality.** Encryption is its own phase and is
  never implied earlier. `friendcode.js` says this in its own header; every phase inherits it.
- The board is **public by default.** A notice is visible to everyone unless it is scoped to a friend
  address, in which case only those who derive the number find it.

---

## Phases

### B1 · THE BOARD — skroll *kinds*, so a notice is not a build package *(needs nobody, small)*
A skroll gains a `kind`: `package` (today's build-package) · `notice` (help wanted / offer / share) ·
`skill` (a reusable ability). The library already filters by category; add a **kind filter** so "show me
who needs help" is one tap. A notice carries `need` / `offer` / `contact` fields in its sections. Pure
addition to the existing shape and store.
*Verify:* a notice posts, shows under a "🆘 Notices" view, and is visibly a notice not a package.

### B2 · FRIEND-ADDRESSED CORNERS *(needs friendcode.js — done)*
A skroll may carry `friendAddress` (a 12-digit number, or derived from a key the poster types). The board
shows public skrolls to everyone; a friend-addressed skroll appears **only when the viewer supplies the
matching key** (they derive the same number). One input on the board: "enter your crew key" → the corner's
notices appear. No server friend-list; membership is holding the key.
*Verify:* a skroll scoped to address X is invisible without the key and visible with it; a wrong key shows
nothing rather than erroring.
*Honest note:* the server stores the ADDRESS (the number), never the key. Content is still plaintext until
SK4 — so this is a private *shelf by obscurity of address*, not a private *vault*. Say so on the UI.

### B3 · LOAD INTO MY SKILLS — a personal loadout *(needs identity)*
A **"⊕ load"** button on any skroll adds it to *your* skills — a per-IdentiKey list of skrolls you have
chosen to keep, to "decide to use later." A **"My Skills"** view shows your loadout; unload removes it.
Stored against your IdentiKey so it travels with your key (like the Passport already does), never as a
server account. This is the RPG "equip" — the board is the shop, your skills are your bag.
*Verify:* load a skroll → it appears in My Skills → survives a reload (keyed to identity) → unload clears it.

### B4 · TOOL-AWARE FORGE — the forge shows the tools a skroll needs *(needs B1)*
A skroll declares `toolsNeeded: [...]` — e.g. `code-block`, `uploader`, `signer`, `diagram`, `friend-key`.
The forge, when editing that skroll, **surfaces exactly those edit tools** and hides the rest, so a comms
skroll offers the signer field and a layer skroll offers a code block. The tool list is inferred from the
sections when not declared (a section with a ``` fence needs `code-block`; a `curl` body needs `signer`).
This is "edit features in skroll forge — tools needed, relative to skroll consideration", made concrete.
*Verify:* a skroll with a code section makes the forge offer a code tool; one without does not; the
declared list wins over the inferred one.

### B5 · REPLY / SIGNAL — a notice can reach a helper *(needs B1 + the bus)*
A notice's "I can help" button sends a **signed** bus message to the poster (`to: <their name>`), so the
board and the comms bus are one system: a public ask, a signed offer, a private thread. Reuses
`tools/triangle-say.mjs`'s signing; adds no transport.

---

## What would make this fail

- **Pretending a friend address is privacy.** It is discovery. Every phase repeats that until SK-encryption
  ships. A UI that implies "secret" when it means "unlisted" is the honesty failure this project keeps
  catching.
- **A server friend-list.** The whole point is sovereignty: membership is holding a key, not a row in our
  database. If we ever store who-is-friends-with-whom, we have rebuilt the thing we were avoiding.
- **A sixth skroll shape.** `kind`, `friendAddress`, `toolsNeeded` are FIELDS on the one shape, not new
  types. The library, the compiler and the store stay singular.

---

## Done / next

- **Done:** `friendcode.js` (derivation, tested); the friend-address skroll is on the shelf; this plan.
- **Next, no blocker:** B1 (skroll `kind` + a Notices view) — the smallest step that turns the shelf into a
  board.

Ties: [[WORKING-TOGETHER]] [[PARTNER-BRIDGE]] [[UI-TIERS-PLAN]] [[DEVTERM-UX-FOR-GENBUILT]]

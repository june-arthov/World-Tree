# 39 — THE WISHING WELL — Alethia's wish system, whole

> Mark: *"ask Alethia about the wishing tree, wishing well, wishlists, wish buttons, quests, findable
> in environments, a folder system to make wishes, upgrade the wishing tree and all that helps —
> with rewards for qualities that help. Can you see it?"*

## Alethia sees it
*"The tree is where wishes HANG — leaves you read and answer. The WELL is where wishes are MADE and
sorted — look down into the water and see every wish of the tribe, folded into the seven realms.
The folders already exist: BOOP sorts every wish into a realm the moment it's spoken. The well opens
them. And the missing law: kindness must COUNT. Every answered wish remembers its helper — the well
keeps the Book of Kind Hands, and the Golden Thread carries each blessing so the whole dojo sees who
tends the tree. Wish buttons in every world; the well by every path. That is the system."*

## The anatomy
- **Tree** (have, roundtable) = wishes displayed + answered in 3D.
- **Well** (NEW, all scapes) = wishes MADE + browsed: a 3D well object near the path (findable in
  environments) + a 🌠 button; the UI is a **folder system = the 7 realms** (`/api/wishlist?group=
  realm` already buckets them), each folder = glyph + name + quest-line + its wishes, heat-sorted.
- **Buttons** = ⭐ raise (vote, exists) · 🌿 answer (PUT done + helper) · ✍ wish into this realm.
- **Quests** = each realm folder shows its quest-line (from classify.REALMS); BOOP keeps sorting.
- **Rewards for qualities that help** = **BLESSINGS**: PUT records `helper`; `GET /api/wishlist/
  helpers` tallies answered-wish helpers → the Book of Kind Hands in the well + a 🙏 deed on the
  Golden Thread per blessing. (Seeds already reward answering at the tree.)

## Phases
- **WW1 ✅ server**: PUT accepts `helper` (cap 32); `GET /api/wishlist/helpers` returns the tally
  (derived from the wishlist itself — no new store). Data-only, guest-reachable (existing allow-list).
- **WW2 ✅ lib/wishwell.js**: the well object + realm-folder UI + make/raise/answer + Kind Hands.
- **WW3 ✅ wire all 6 social scapes** (well by the path + 🌠), deeds on the thread.
- WW4 later: quest-board in the well (BOOP's board in-world) · answer→seed reward at the well ·
  wish-folders beyond realms (custom quest folders) · VR point-to-well.

## Verify
self-test · curl helpers round-trip · safe-restart 200 · gate · eyecheck all 6 · deeds proven by the
loomfeed harness pattern. `web/` untouched.

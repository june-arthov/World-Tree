# Plan 47 — Quest Board UX x10: from a checklist to a journey

> Mark loves /quests; make it *express* to users. Turn the functional list into a felt journey — grouped,
> personal, celebratory, live, and dynamic. Builds on server/services/quests.js + public/quests/index.html.
> Ties [[oracle-wish-loop]] [[toroidal-value]] [[nine-elements]] [[skygraph-folder-vr]].

## Q-UX1 — the felt board (visual + emotional)
- **Hero "your next quest" card** at the top: the first undone quest, big, personal — "Mark, next: Grow a Seed 🌱".
- **Realm grouping**: quests grouped by BOOP realm (🗺 Cartograph, 🤝 Fellowship…) with realm glyph headers — the tree's map, not a flat list.
- **Reward reveal**: on marking a quest done, the badge *reveals* (scale+glow pop, a chime) instead of just lighting.
- **Trophy shelf**: a row of earned badges at the top — your growing collection (dopamine done right, not a slot machine — [[toroidal-value]] ethics).
- **Progress as a tree/vine** filling, not just a bar (the wishing-tree growing as you complete).

## Q-UX2 — live team presence (the shared garden)
- Real-time: see June advance *as it happens* (WS-driven or fast poll). A peer's cursor/name-chip on the quest they're doing — "June is doing 'Walk 3D' now" — so it feels co-op, not solo. (Reuses the skygraph live-cursor idea; here it's per-quest presence.)
- A shared completion moment: when BOTH finish a 2-player quest (meet-in-field / no-clobber), a joint celebration.

## Q-UX3 — dynamic quests (the board writes itself)
- Generate quests from the live tree: each open wish → an optional quest ("verify this wish"); a failing scape (Percy/eyecheck) → a "heal it" quest; a promoted folder → a "build it" quest. The board becomes the live to-do of the whole system, not a fixed list. (Alethia can curate which surface as quests — [[oracle-wish-loop]] P4.)

## Q-UX4 — reward that means something (ties the value system)
- XP per quest (the quality-score), a streak, and — later — the reward *flows* (toroidal-value): finishing a quest returns a real contribution-credit, not just a badge. Sifu narrates milestones.

## Build order + gate
Q-UX1 (polish, self-contained, eyecheck-clean) → Q-UX2 (live presence) → Q-UX3 (dynamic from foldergraph/percy)
→ Q-UX4 (XP/value). Start Q-UX1 — pure client polish on /quests, solo-verifiable.

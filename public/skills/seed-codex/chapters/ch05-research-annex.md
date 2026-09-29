# Chapter 5: The Research Annex — Echoes Verified from the Living Web
*Source: PRODUCTION BIBLE research annex (deep-research engine, 2026-07-19: 106 agents · 24 sources · 115 claims extracted · top 25 adversarially verified by 3-vote panels · 25 confirmed, 0 refuted. Sources: SEC filings, peer-reviewed ACM papers, standards bodies.)*

## Core Idea
**The one pattern above all lanes**: *sovereignty features succeed when wrapped in mainstream UX and open licensing, and fail when they demand user-held cryptography or depend on proprietary data.*

## Lane 1 · Self-Sovereign Identity → feeds Phase 1 (ROOTS)
- **The graveyard is real**: uPort, Jolocom, LifeID, Blockstack identity — dead. Sovrin MainNet (the flagship, WITH social recovery) shut down 2025-03-31. A March-2025 University-of-Zurich survey found NO analyzed SSI system with ~1M-user production adoption. *(arXiv 2503.15964, verified 3-0)*
- **The living exception**: Bluesky's AT Protocol — self-certifying `did:plc` at 3M users in 11 months, ~40M by 2026 — shipped by *rejecting* user-held keys: custodial signing keys + email reset by default, with **reversible account migration** as the real sovereignty mechanism. *(ACM CoNEXT 2024, Kleppmann et al., 3-0)*
- **Peer warnings**: Nostr's manual key custody unsolved (rotation NIP unadopted); Scuttlebutt's single-device key can permanently lose accounts. *(3-0)*
- **STOLEN LESSON**: self-certifying IDs + easy custodial default + always-open exit door + guardian recovery. **Never make a newcomer free-solo cryptography.**

## Lane 2 · Spatial Addressing → feeds Phase 1 (ROOTS)
- **OGC GeoPose 1.0** — adopted, stable (2022, three independent implementations): the right pose language for the Dreamfield Address. *(3-0)*
- **GPS-anchored WebXR does not exist in any browser** — WGS84 reference space only *proposed* to W3C March 2025. Everyone builds their own geo-alignment; the frontier is genuinely open. *(3-0)*
- **Open AR Cloud's OSCP stack** — MIT, royalty-free, incl. OpenVPS (Nokia Bell Labs 2025), repos active July 2026. Caveat: reference-quality code, small community. *(2-1, medium confidence)*
- **Google Photorealistic 3D Tiles** — 2,500+ cities via Cesium, BUT: no caching, no derivatives, no offline; EU/EEA new projects cut off July 2025. **Structurally incompatible with sovereignty as a foundation.** *(3-0, all five sub-claims)*
- **STOLEN LESSON**: GeoPose for the spec; own the geo-alignment layer; open stack for bones; Google tiles as optional streamed scenery only — never a dependency.

## Lane 3 · Creator Economies → feeds Phase 6 (FRUIT)
- **Roblox FY2024, audited (SEC 10-K)**: $922.8M to creators of $4,369.1M consumer spend ≈ **21%**. ~24,500 qualified to cash out; ~17,000 did — **0.02% of 82.9M daily users**. The economy rides on ~1.2% who pay. *(3-0, arithmetic independently rechecked)*
- **STOLEN LESSON**: extraction, quantified and legally attested. The dreamfield inverts it: creator-majority split (≥70% constitutional floor), direct supporter rails (gifts, patronage, commissions) BEFORE any platform cut.

## Lane 4 · Trust Ladders → feeds Phase 5 (BRANCHES)
- **The 2023 Stack Exchange strike** (ACM CSCW 2026 post-mortem: 2,070 messages + 14 interviews): the rot began YEARS before the trigger — the unexplained 2019 removal of a trusted moderator marked the slide from participatory to unilateral governance. The AI policy merely lit spilled fuel. *(3-0)*
- **STOLEN LESSON**: ladders run on **process legitimacy, not policy content**. Earned rungs must be constitutionally protected — witnessed on the tree, never unilaterally erasable.

## Lane 5 · Portable 3D Content → feeds Phase 3 (SIGHT) — HONEST GAP
- **Zero claims survived verification.** Signed portable 3D on today's standards (glTF+KHR signing, VRM, OMI, C2PA-for-3D) is UNPROVEN ground — no standard to lean on, no incumbent to be behind. The `.jelly` envelope stays self-reliant (glTF payload inside our own signed envelope).

## Next Research Sorties (kept as quests)
1. Signed portable 3D — fresh pass (C2PA provenance for 3D, OMI status, Ed25519-over-glTF)
2. The KIND half of creator economies — Second Life, VRChat, itch.io, Bandcamp splits and creator-survival rates
3. What makes trust ladders SUCCEED — Wikipedia's working rungs, healthy DAO designs
4. Can self-hosted OpenVPS scale for us, or does GPS+GeoPose suffice?

## Read-By Date
Time-sensitive facts verified July 2026 (Sovrin died 2025; Bluesky's Swiss PLC association by March 2026; Google EU cutoff July 2025; OARC active July 2026). **Re-verify before load-bearing decisions after ~2027.**

## Key Takeaways
1. Wrap sovereignty in mainstream UX; keep the exit door open — that's the whole game.
2. Build on adopted standards (GeoPose) where they exist; where they don't (signed 3D, geo-WebXR), you're the frontier — act like it.
3. When the numbers matter, use audited ones (SEC filings beat blog posts).
4. Refuted-nothing ≠ know-everything: Lane 5's empty result is itself load-bearing knowledge.

## Connects To
- **Ch 3**: Phase 1's key-mercy and address decisions implement Lanes 1–2
- **Ch 4**: the charter (Lane 3) and HAND law (Lane 4)

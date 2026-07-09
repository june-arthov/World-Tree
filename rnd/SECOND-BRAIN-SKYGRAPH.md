# 🧠🦾 SECOND BRAIN × SKYGRAPH — the useful graph (2D → 3D → splat nodes)
*(2026-07-09 · ingest: RoboNuggets tutorial + tobi/qmd + garrytan/gbrain + Graphify-Labs/graphify ·
scout-analyzed, concepts adopted, stacks refused · for Juna's "mind map that's also 3D")*

## The thesis (from the tutorial, confirmed by all three repos)
A graph view is worth ~30% — the other 70% is **deterministic retrieval**: score WITHOUT reading
→ open the best doc → read only the relevant SECTION → follow pointers → hand the passage to the
model. Measured ~40% token savings (tutorial), 71.5× fewer tokens/query at corpus scale
(graphify), "the graph is the load-bearing wall" (+31 P@5, gbrain). And the graph itself must be
USEFUL: counts per department, trust/risk on connected applications, retire-what-you-forgot on
routines, open-file-from-node — never decoration.

## What the three repos taught (full scout report in session; essentials)
- **qmd (tobi/Shopify)**: the CONTEXT TREE — per-folder one-line descriptions returned WITH every
  hit so the model disambiguates without opening anything; line-range addressing
  (`#docid:120:40`) as a first-class URI; position-aware blending that never lets fancy ranking
  destroy an exact match. REFUSED: GGUF model zoo, sqlite-vec, LLM query-expansion/rerank.
- **gbrain (Garry Tan)**: ZERO-LLM auto-link on every write (3 regexes → typed edges — the graph
  grows for free); the EVIDENCE CONTRACT (every hit says WHY: exact_title/alias/keyword/weak +
  exists/probable/unknown); source-tier boosts (curated outranks bulk); staleness as part of the
  answer. Markdown-repo as source of truth, DB as disposable index — exactly our shape.
  REFUSED: Postgres/pgvector, hosted reranker, job-queue daemon.
- **graphify (YC)**: edge PROVENANCE rubric — EXTRACTED 1.0 / INFERRED 0.55-0.95 / AMBIGUOUS
  (flagged) — you always know read-vs-guessed; query/path/explain verbs over a compact graph the
  assistant reads INSTEAD of files; god-nodes + staleness as analytics; content-hash incremental
  indexing; WHY-comments as rationale nodes. (We ingested graphify before — this deepens it.)
  REFUSED: Python/tree-sitter/NetworkX/Leiden/whisper.
- Video description names RUBRIC (getrubric.app) — a commercial agent command centre; noted, not
  needed. Comments unobtainable (client-side render) — checked honestly.

## SHIPPED TODAY (phase 1)
1. **Recall v2** (`server/services/recall.js`): section-level retrieval (split on headings,
   return the exact passage ≤500ch), heading scores, ONE-HOP pointer-follow on the top hit's
   [[link]] stubs, the FAT-FILE LAW (body score normalized by log2(size) — small precise notes
   outrank fat journals; the SESSION-LOG lesson finally fixed), and the EVIDENCE CONTRACT
   (exact_title / heading_hit / title_partial / keyword_match / weak_match). Every council brain
   call grounds on this (k=4) — sharper + cheaper on every call.
2. **/api/brainmap** (`server/services/brainmap.js`): the ARMS projection — Applications (pm2 +
   bridges + brains, names only, never secrets), Routines (crontab parsed + event-driven wakes),
   Memory (live counts: POEM notes, rnd, plans, council souls, rings, event logs), Skills
   (.claude + K7 castable library + SOPs). Cached 60s, read-model.
3. **SkyGraph 2D 🦾 ARMS lens**: one button → the whole agentic OS as four hub rings with counts,
   trust/risk note on applications, retire note on routines — the tutorial's view, on our graph.

## THE PHASES (stones filed in bd)
- **P2 — auto-link on write + edge provenance**: every markdown write (poem log, journals,
  plans) runs the 3-regex extract → typed edges w/ EXTRACTED/INFERRED/AMBIGUOUS confidence;
  skygraph renders solid vs dashed. (gbrain's load-bearing wall + graphify's rubric.)
- **P3 — context tree + incremental index**: per-folder one-liners (MEMORY.md lines are the
  seed) returned with every recall hit; indexer skips unchanged sha256 (O(changed) rebuilds).
- **P4 — brain-first verbs + staleness**: foldergraph gains explain/path/neighbors; council
  contracts gain the "query the graph BEFORE opening files" paragraph; staleness lens (no write
  in N weeks → dim + "retire?" flag).
- **P5 — 3D mind-map**: skygraph3d gets the ARMS + knowledge lenses (same brainmap/knowledge
  data, foldergraph-core keeps 2D/3D driftless); node click → open file/route.
- **P6 — SPLAT NODES (Juna's far vision)**: nodes that carry a Gaussian-splat payload — a memory
  you can step INTO (splats arrive as glTF extension per Khronos; `splat` is already a routed
  asset kind + K6 provenance). A ring on the tree whose splat is the room where it was granted.

## The law of this lane
Deterministic before generative. Evidence before score. Sections before files. The graph is for
DECIDING, the corpus is for READING, and the model is for ANSWERING — in that order.

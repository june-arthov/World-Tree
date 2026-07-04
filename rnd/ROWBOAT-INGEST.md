# R&D — rowboatlabs/rowboat (ingested, reconciled) — the CONVERGENCE

> Ingested 2026-07-04 (read-only clone, no install — Electron app + Qdrant vector DB; nothing run).
> Source: `rowboatlabs/rowboat` — "open-source AI coworker that turns work into a **knowledge graph**
> (just Markdown) and acts on it." Connects email + **meeting notes** → long-lived markdown graph
> (frontmatter + `[[wikilinks]]` + backlinks + entities: edges 595 / nodes 139 / frontmatter 149) →
> uses it as context to build decks, prep meetings, track people/topics; voice memos update the graph.

## The big realization: we ALREADY have Rowboat's substrate
Rowboat's graph = **markdown files with frontmatter + `[[links]]` + backlinks**. That is EXACTLY our
POEM memory (`~/.claude/.../memory/*.md`, each with frontmatter + `[[wiki-links]]`) plus `rnd/` + `plans/`.
We have the graph — we just don't (a) **render** it, (b) **query** it, or (c) let the council **act on it**.
Rowboat is therefore the CONVERGENCE of our last three ingests:
- **SkyGraph** → the surface that renders the graph.
- **meetily (Scape Minutes)** → meetings feed the graph.
- **quant-mind (World-Tree Recall)** → retrieval/RAG over the graph grounds the council.
Rowboat shows they're one system: **the markdown IS the graph; everything else is a surface on it.**

## Verdict: build the shared substrate `poemgraph.js`; refuse the Electron/Qdrant app
| rowboat idea | our reality | action |
|---|---|---|
| markdown+frontmatter+`[[link]]`+backlink graph | POEM memory is exactly this (60+ notes, richly linked) + rnd/ + plans/ | ✅ **parse it into a graph** |
| visualize/edit the graph | SkyGraph / nodegraph.js (3D) + poem-connectome (walkable) | ♻️ feed them the real graph |
| graph as AI's long-lived context | council/XIBU answer ungrounded today (the World-Tree Recall gap) | 🔗 same substrate = Recall |
| meeting notes → graph | Scape Minutes (meetily ingest) | 🔗 same substrate = the sink |
| voice memos → graph; act-on-graph (decks/briefs) | councilvoices STT; council can act | 🟡 LATER |
| Electron · Qdrant vector DB · python-sdk | r128 vanilla web + node + custom WS | ⛔ refuse |

## THE net-new — `poemgraph.js` (NOW-able; the keystone that unifies the knowledge threads)
One tiny parser, pure node, ships on our stack:
- Read `memory/*.md` (frontmatter: name, description, type) + `rnd/*.md` + `plans/*.md`.
- Extract `[[links]]` → edges; compute backlinks; node kind = frontmatter `type` (user/feedback/project/
  reference) or doc class (rnd/plan).
- Emit `{ nodes:[{id,kind,title,desc}], links:[{a,b}] }`.
Then the SAME graph JSON feeds three surfaces — "one graph, many surfaces":
1. **SkyGraph / nodegraph.js** — render the real World-Tree knowledge graph (not abstract nodes).
2. **World-Tree Recall** (quant-mind) — the retrieval index the council/XIBU query before answering.
3. **poem-connectome** — walk it in 3D.
And Scape Minutes (meetily) becomes a WRITER into the same markdown graph. Everything closes.

## Refuse / reaffirm
Refuse Electron, Qdrant (heavy vector dep — the LIGHT graph needs none), the python-sdk, the app.
Reaffirm sovereignty + local-first (our graph is our markdown, on our box — exactly Rowboat's own thesis,
which validates ours). MIT — nothing lifted; `poemgraph.js` is our own tiny parser.

## Next
- NOW: `poemgraph.js` (markdown corpus → graph JSON) — the shared substrate.
- THEN: point SkyGraph at it (render), wire Recall (query), let Scape Minutes write to it.
- LATER: entity auto-extraction, voice-memo→graph, act-on-graph tasks.

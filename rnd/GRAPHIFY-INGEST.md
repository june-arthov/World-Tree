# R&D — safishamsi/graphify (ingested, reconciled) — "codebase → knowledge graph"

> Ingested 2026-07-04 (read-only, via the repo — NOTHING installed; ships a Python `graphify` CLI +
> tree-sitter + optional Neo4j/FalkorDB + faster-whisper, treated as untrusted per our law). Source:
> `safishamsi/graphify` (MIT). What it is: turns an entire **codebase into a queryable knowledge graph** —
> tree-sitter AST parse (36 langs, offline) + LLM extraction for docs → `graph.json` + interactive
> `graph.html` + a `GRAPH_REPORT.md` (god-nodes, surprising connections, suggested queries) + a
> `graphify query "what connects X to Y?"` interface + Leiden community detection + an **MCP server**.
> Local-first, multi-LLM (Gemini/Claude/OpenAI/**DeepSeek**/**Ollama**/Bedrock…).

## The uncanny mirror (the closest yet — it's our own plan, for code)
graphify is **poemgraph's code-sibling** and it validates the entire plan-45 direction at once:
- `graph.json` = our poemgraph output; `graph.html` = SkyGraph; **multi-LLM incl DeepSeek** = our brain.js
  seam (we're already on DeepSeek); the **query interface** = the ask-the-graph we just shipped; the **MCP
  server** = plan-45's F6 AI-MCP lane; **local-first / git post-commit rebuild** = our sovereignty + gate.
- The one thing it has that we don't: it graphs **CODE** (AST imports/calls/inheritance), not just docs.

## The answer: nest the CONCEPTS, refuse the Python engine
Do NOT install the Python CLI / tree-sitter / Neo4j / faster-whisper on prod (a whole separate untrusted
stack — the no-installer law). Take the *shapes*, folded into plan 45:
1. **A CODE knowledge graph (the real NET-NEW).** We graph our docs but never our code. A tiny node-only
   extractor over OUR JS — `require('…')` + `<script src>` + service mounts — yields file/lib nodes + import
   edges. Fold it into `unify()` as a `code` source → SkyGraph shows the **actual system architecture**, and
   Recall/brain can answer "what connects net.js to the scapes?" No tree-sitter, no install — regex/require
   graph of our own repo, node-testable. *(concept ports; engine refused)*
2. **`# WHY` / `# NOTE` comment extraction → the LENS.** graphify surfaces explanatory comments as edges.
   Perfect fit: harvest our own `WHY:`/`NOTE:` comments into a node's `quality.why` — the code *documents its
   own lens* ([[skygraph-folder-vr]] WHO/WHAT/WHY).
3. **GRAPH_REPORT — "god nodes" + surprising connections.** poemgraph already computes degree/hubs; add a
   report: top hubs (god nodes) + cross-realm edges (surprising) + suggested queries. Ties [[halo-ingest]]
   (learn-from-our-own-structure) and sharpens `harness-retro`.
4. **Path-query in ask-the-graph.** graphify's "what connects X to Y" = a shortest-path over the graph +
   a brain explanation. A small upgrade to the ask-the-graph we shipped (BFS between two spotlit nodes).
5. **MCP server shape** validates plan-45 F6: the AI queries the graph via MCP (bounded, read-first).

## Verdict table
| graphify idea | ours | action |
|---|---|---|
| codebase → graph (AST) | poemgraph (docs only) | ✅ **build-lite** — a require/import extractor over our JS, folded into unify() |
| `# WHY`/`# NOTE` comments as edges | the WHO/WHAT/WHY lens | ✅ harvest our own WHY: comments → quality.why |
| GRAPH_REPORT god-nodes + surprises | poemgraph degree/hubs | ✅ cheap — add a report + suggested queries |
| `what connects X to Y` query | ask-the-graph (shipped) | 🟡 add BFS path-query + brain explanation |
| MCP server for tool access | plan-45 F6 AI-MCP | ♻️ validates the lane |
| multi-LLM incl DeepSeek/Ollama, local-first | brain.js LLM_* | ✅ already aligned |
| Python CLI · tree-sitter · Neo4j · faster-whisper | node + our WS + JSON | ⛔ refuse — untrusted stack on prod |

## Refuse / reaffirm
Refuse the Python engine + every heavy dep + the CLI installer. Reaffirm: node-only, our repo, our brain,
JSON on disk — the same sovereignty. MIT, concept only.

## Next (buildable, all node-only, zero prod risk)
- Extend `tools/poemgraph.mjs` (or a new `tools/codegraph.mjs`) to parse our JS requires/`<script src>` into a
  **code graph**; add it as a `code` source in `foldergraph-core.unify()` → a new "code" realm/layer in SkyGraph.
- Add a `GRAPH_REPORT` mode (god-nodes + surprising cross-realm edges + suggested queries).
- Later: BFS path-query in ask-the-graph; harvest `WHY:` comments into `quality.why`.
Ties [[skygraph-folder-vr]] (plan 45) · [[hermes-agent-ingest]] (brain) · [[halo-ingest]] (self-analysis) ·
[[rowboat-ingest]] (one graph, many surfaces) · [[uitars-ingest]] (the MCP bound).

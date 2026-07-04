# R&D — LLMQuant/quant-mind (ingested, reconciled)

> Ingested 2026-07-04 (read-only clone, no install — prod box). Source: `LLMQuant/quant-mind` — a
> knowledge-extraction + retrieval framework for quantitative finance: ingest unstructured content
> (papers/news/filings) → parse → chunk → **embed** → **semantic knowledge graph** → **retrieval (RAG)**.
> Python/uv. Modules: `preprocess/{fetch,format}` · `knowledge` · `flows` · provider-abstracted
> `EmbeddingBlock`.

## Two filters up front
1. **FINANCE IS DEFERRED for us** (memory: dream-economy — sovereignty-first, never pay-to-wish). We do
   NOT take the domain (alpha/factors/market data). Reaffirmed.
2. **The ENGINE is a general knowledge pipeline** — and it's exactly the mature form of what our
   POEM / poem-connectome / SkyGraph / `[[wiki-link]]` memory graph are already groping toward.

## Verdict: take the KNOWLEDGE-PIPELINE shape (for OUR corpus), refuse finance + the Python/vector stack
| quant-mind idea | our reality | action |
|---|---|---|
| ingest→parse→chunk→embed→graph→retrieve | rnd/ + plans/ + memory/ + wishes = a big unstructured corpus (this session alone added lots) | ✅ **the shape** applies to OUR knowledge |
| **semantic knowledge graph** | POEM `[[links]]`, poem-connectome (walkable graph), SkyGraph/nodegraph.js | ♻️ we have the graph substrate — add retrieval |
| provider-abstracted `EmbeddingBlock` | our Loom/`Sys` provider seam (refine ingest) | ♻️ one embedding-provider seam IF we add embeddings |
| RAG retrieval | none — the council/XIBU answer ungrounded in our own decisions | 🟡 **the gap to close** |
| embeddings / vector DB | node/vanilla, no vector DB; Anthropic billing-blocked | 🟡 LATER (needs a model) — light version needs none |
| Python · uv · finance domain | r128 vanilla web + express + custom WS | ⛔ refuse |

## The net-new — "WORLD-TREE RECALL" (R&D / LATER; the light version ships on our stack)
A retrieval layer over our OWN corpus so the council/XIBU answer grounded in what we've actually
decided — "what have we said about the renderer? which wishes became worlds? what did MERLIN owe?"
- **LIGHT (our stack, no vector DB):** index `rnd/*.md` + `plans/*.md` + `memory/*.md` by section +
  the `[[link]]` graph; a keyword/section search endpoint the guide/XIBU calls before answering. Ships
  today — pure node, reuses the connectome graph.
- **RICH (LATER):** real embeddings via one provider seam (a local/small embedding model — NOT
  Anthropic, which is billing-blocked; keeps it sovereign/local), semantic search + clustering.
- Surfaces: the answer feeds councilask/guidebutton (grounded replies) + SkyGraph (browse the graph) +
  poem-connectome (walk it). "One graph, many surfaces" (memory: noda-integration / fusion / skygraph).

## Refuse / reaffirm
Refuse the finance domain, the Python/uv framework, and a heavy vector-DB dependency. Reaffirm
sovereignty: our knowledge stays ours, queried locally — no external knowledge SaaS. MIT — nothing lifted.

## Next
- NOW-seed: a markdown-corpus section index (rnd+plans+memory) the guide can grep-search — light, sovereign.
- LATER: embeddings via a local provider seam; wire retrieval into councilask + SkyGraph + connectome.

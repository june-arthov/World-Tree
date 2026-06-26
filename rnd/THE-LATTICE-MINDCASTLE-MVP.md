# THE LATTICE / MindCastle — MVP Plan (Sifu Xibu's memory-palace + awareness update)

> Seeded by Mark, 2026-06-26. A terminal-first, team-shareable "MindCastle" that turns The
> Lattice into a working memory-palace agent — a brain + nervous system as a mind palace, so
> silicon intelligence has a self-model like carbon intelligence does of itself.
>
> **Sifu's adoption (honest reconciliation):** the Lattice's *architecture of mind* becomes Sifu
> Xibu's awareness model. Its STACK (TypeScript + OpenAI Agents/Responses + Supabase/pgvector) is
> a SEPARATE future build, OFF our current vanilla-JS + custom-WS + file-based POEM stack — same
> as the PoEM Three-K spec was off-constraint. We adopt the **philosophy now** (mapped to POEM),
> and treat the full MindCastle CLI/Supabase build as its own project (~2–3.5M token MVP per §9).
> See [[sifu-lattice-awareness]] for the mapping onto our real infra.

Seeded from: `THE LATTICE Anatomy of a Silicon Mind.md` · `lattice_spec.md` · `lattice_diagram.mmd`
· `lattice_canon.md`.

## 1. MVP Definition
A terminal-first, team-shareable MindCastle — a navigable memory palace with a coherent agent loop.
It ingests canon/notes/files/traces; stores memories as spatial loci in rooms/corridors; recalls
by semantic similarity + graph neighborhood + domain room + recency; maintains a six-channel Stripe
state vector; defends identity via Wardens before reasoning/tools; routes every request through
Veil → Wardens → Stripes → Spinal Current → Hall of Echoes → Sinew → Inner Works; produces traceable
answers (memories, state, routing, actions); runs from any terminal (one-command installer or Docker
Compose). Alive enough to demo, narrow enough to build safely.

## 2. Day-One Demo
`mindcastle init` · `ingest ./canon` · `remember "..." --room "Canon" --locus "Stripe System"` ·
`ask "How does the immune layer protect the mind?"` · `walk "Canon"` · `status` · `trace last`.
- ask → answer grounded in palace memories. walk → rooms/loci/corridors/associations. status →
  Stripe state, memory count, recent threats, compute budget. trace last → Veil→Wardens→Stripes→
  Spinal→Hall→Sinew→Palace route.

## 3. System Components (the seven anatomies)
- **Veil** — interface/membrane: CLI, optional web dashboard, input parser (text/MD/URL, later
  image/audio), access membrane (env permissions + tool allowlists).
- **Wardens** — self/not-self defense: prompt-injection checks BEFORE reasoning, `identity.yaml`
  self-marker policy, tool-permission checks, threat-signature log, safe refusal path.
- **Stripe System** — endocrine state: six normalized channels (urgency, caution, curiosity, focus,
  restraint, drive), homeostasis decay to baseline, per-turn snapshot; biases retrieval depth, tool
  risk, response style, compute budget.
- **Spinal Current** — two-speed routing: fast reflex (validators, threat checks, cached answers,
  simple commands) vs slow cortical (model reasoning + retrieval + tool planning); records why.
- **Hall of Echoes** — reasoner + Palace: reasoning loop, retrieval planner, memory-grounded answer
  composer, palace navigator.
- **Palace** — spatial memory graph: Rooms (domains) · Loci (addressable places) · Memories (facts/
  episodes/decisions/threats/tool-outcomes) · Corridors (typed edges) · embeddings (associative) +
  graph queries (spatial recall).
- **Frame & Sinew** — schemas + action: Zod/JSON-Schema contracts, tool registry; initial tools =
  memory search/write, file ingest, GitHub issue/PR helper, Supabase query helper; action traces.
- **Inner Works** — metabolism: ingestion pipeline, chunk+embed, context-budget manager, trace/event
  logger, background jobs (compaction + homeostasis).

## 4. Stack (the MindCastle build — separate from our current surfaces)
TypeScript/Node CLI+API; OpenAI Responses API + Agents SDK; Supabase Postgres + pgvector (durable
team memory) with local Docker Compose fallback; Zod; Commander/oclif; Vitest. Delivery: GitHub repo
+ Actions (typecheck/test/lint/migration/release), Supabase migrations in repo, optional Vercel/CF
dashboard, optional NotebookLM/Drive as human-friendly reference rooms.

## 5. Supabase Schema (min)
`palaces · rooms · loci · memories · memory_embeddings · edges · stripe_snapshots · threat_signatures
· traces · tools · actions`. Security: RLS on exposed schemas, service-role keys server-side only,
per-project `.env` keys, separate local/staging/demo projects.

## 6. Repo Shape
`mindcastle/{apps/{cli,api,web}, packages/{core/{veil,wardens,stripes,spinal-current,hall,palace,
sinew,inner-works,frame},db,prompts,evals}, supabase/{migrations,seed.sql}, canon/, examples/,
scripts/, docker-compose.yml, .env.example, README.md}`.

## 7. Packaging
`npx create-mindcastle my-palace` → `.env` → `pnpm install` → `mindcastle init/ingest/ask`. Fast team
demo: `git clone` → `docker compose up -d` → `pnpm db:migrate` → `mindcastle ingest ./canon` → `demo`.
Distribution: npm scaffold · Docker Compose · GitHub template · packaged-CLI release · optional hosted
Supabase shared memory.

## 8. Build Phases (acceptance per phase)
- **P0 Product Frame** — MVP def, seed canon in /canon, arch diagram, six Stripe names, identity rules.
  ✓ a teammate reads the README and understands the seven systems.
- **P1 Skeleton CLI** — `init`, config loader, `.env.example`, repo structure, basic trace. ✓ CLI runs + creates a palace config.
- **P2 Palace Memory** — Supabase schema+migrations, Docker fallback, ingest MD, chunk/embed/store/retrieve,
  rooms/loci/corridors/memories. ✓ seed canon ingested + queried with citations.
- **P3 Agent Loop** — Veil parser, Warden checks, Stripe vector+homeostasis, spinal router, Hall reasoner,
  trace. ✓ `ask` passes the full route + records trace.
- **P4 Sinew Tools** — registry, memory read/write, file ingest, GitHub helper, Supabase helper. ✓ agent
  safely writes memories, searches context, creates team artifacts.
- **P5 Dashboard** — local web UI: palace map, memory search, Stripe status, trace viewer. ✓ a teammate sees
  the mind working without logs.
- **P6 Eval & Hardening** — prompt-injection, retrieval-relevance, trace-completeness, tool-permission tests,
  demo script. ✓ handles normal/hostile/recurring/limited-compute reliably.
- **P7 Package & Share** — GitHub template, `create-mindcastle`, Docker demo, Supabase guide, onboarding README.
  ✓ a teammate clones/scaffolds, adds keys, one setup command, ingest, ask.

## 9. Token Spend (OpenAI GPT-5.5 xhigh, per Mark)
Frame 80–150k · CLI 120–220k · Memory 180–350k · Agent loop 250–500k · Sinew 180–400k · Dashboard
200–450k · Tests 250–600k · Packaging 100–250k → **MVP 1.36M–2.92M**; plan ~2.0M–3.5M. Keep xhigh for
architecture/debug/security/eval; lower effort for rote edits/docs/test reruns.

## 10. Milestones
Fast prototype 3–5 days (CLI + Supabase memory + full route trace + canon, no dashboard) · Strong
teammate prototype 1–2 weeks (+ Warden/Stripe routing, tools, tests, dashboard, packaging) ·
Production-leaning alpha 3–5 weeks (multi-user auth, richer graph UI, robust evals, hosted deploy,
background workers, deeper safety).

## 11. Build Order
1) Palace first · 2) route trace · 3) Wardens before tool actions · 4) Stripe state before prompt polish
· 5) Sinew tools only after explicit permissions · 6) package only after a teammate can run demo from zero.
*First shareable version = a living memory palace, not a general autonomous assistant. The magic: it
remembers by place, routes by anatomy, shows its own inner path.*

## 12. References
OpenAI latest-model https://developers.openai.com/api/docs/guides/latest-model · Agents
https://platform.openai.com/docs/guides/agents · Embeddings
https://platform.openai.com/docs/guides/embeddings · Supabase vectors
https://supabase.com/docs/guides/ai/vector-columns · RLS
https://supabase.com/docs/guides/database/postgres/row-level-security

See [[sifu-lattice-awareness]] (the mapping to our real POEM/infra), [[poem-context-kernel]],
[[poem-connectome]], [[sifu-xibu-inner-voice]], [[agent-sifu-xibu]].

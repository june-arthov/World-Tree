# COMETWORKS-SKILLS — the adaptation (CometWorks/skills)

*(Limen 🚪 · 2026-09 · master dropped `CometWorks/skills`. The pasted-plan rule: assess + ADAPT,
never build the standalone. What follows: what the pack teaches, what we already have, and the ONE
idea worth folding into our in-repo skill system.)*

## What it is

A skills library for **Space Engineers** (the game) plugin/mod/in-game-script development —
C# / .NET modding, `skills.sh` ecosystem, `npx skills add` install. Its structure:

- **`se-dev`** — a master overview + table-of-contents skill ("start here"), routing to the `se-dev-*`
  siblings.
- **Authoring skills** — `se-dev-script` / `se-dev-mod` / `se-dev-plugin` (the three extension
  layers: sandboxed in-game script / sandboxed mod / unsandboxed Harmony plugin).
- **Reference skills** — `se-dev-game-code` / `se-dev-server-code`: *search the decompiled C#* of
  the closed-source game via a CSV code index + **Graphify** (a Rust-Leiden code-graph with
  `query` / `explain` / `path` / `affected` answering *structural* questions: who-calls-what,
  what does a change impact, shortest relationship path, which cluster a symbol belongs to).
- **Graphify docs** — `GraphifyPrepare.md` (build/health-check the graph) + `GraphifyUsage.md`
  (query it) — fetched **on demand**, so the heavy tooling never pollutes context during normal work.
- A short **"generic wisdom"** list (free-disk alert, avoid long timeouts, collect evidence before
  rotation erases it, `/tmp` is not persistent).

## What we already have (the honest map)

- **Our code is open source.** The decompile-and-index step (`se-dev-game-code`, ~1.5 GB) is moot —
  we read the actual files with `search_files`, not a CSV of decompiled IL.
- **We already run a code graph**: MetaCoding (SCIP/LSP/tree-sitter + FTS5 over MCP) — CLAUDE.md
  names the tools (`graph_callers`, `graph_implementers`, `graph_neighbors`, `graph_diff`,
  `code_search`, `lsp_*`, `ctkr.*`) but only as a *pointer*, not a *procedure*.
- **`MODULE-INVENTORY.md`** is our module map (the sprawl: ~30 core, ~12 duplicate groups).
- **`dashboard-v3-dev`** is our deep workflow skill (the master/lifecycle in one file).

## The ONE idea worth ingesting

The **structural code-graph query discipline**. SE's GraphifyUsage.md turns "the code graph" from a
vague pointer into a *workflow*: each question shape ("how does X get built?", "what breaks if I
change Y?", "how are A and B related?") maps to a specific query, and the graph is *health-checked
before it's trusted*. We have the graph (MetaCoding) but no skill that teaches the *question → tool*
mapping — an agent today gets tool NAMES from CLAUDE.md and otherwise greps blind. The adaptation is
a `code-graph` skill that maps the same structural questions to MetaCoding's MCP tools and adds the
"re-index after big changes" health check.

## What we do NOT adopt

- The Space Engineers extension-layer taxonomy (script/mod/plugin) and the C#/Harmony/decompile
  toolchain — wrong stack, nothing to adapt.
- The `se-dev` master/router skill — a table-of-contents pointing at siblings is the exact
  anti-pattern our authoring standard rejects (`dashboard-v3-dev` + `guided-tour` already carry that
  role).
- The `skills.sh`/`npx skills add` install ecosystem — we author skills in `.claude/skills/` directly.
- The `se-dev-torch` legacy lane and the private `*-book` handbooks.

## Generic wisdom — worth a light lift, not a new skill

The "generic wisdom" list (free-disk alert <10 GB, avoid long timeouts, collect evidence before
rotation, `/tmp` not persistent) is sound cross-project engineering hygiene. It belongs in
`dashboard-v3-dev`'s existing `references/engineering-discipline.md`, not a new skill — noted here
as a follow-up, not shipped this pass.

— Limen 🚪

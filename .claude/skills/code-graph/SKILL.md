---
name: code-graph
description: "Ask the Xibudojo code graph (MetaCoding MCP) the structural questions — who-calls-what, what-does-a-change-impact, where-is-this-wired — instead of blind grep."
---

# Code Graph — ask MetaCoding, don't grep blind

The repo is indexed by **MetaCoding** (SCIP/LSP/tree-sitter graph + FTS5, served over MCP). For
*structural* questions — who-calls-what, what does a change impact, how are two symbols related —
the graph answers in one call what a grep would take twenty. Use it *alongside* `search_files`,
not instead of it: grep finds literal text; the graph finds relationships the AST and string index
know about.

## When to Use

- "Who calls / references X?" — you'd otherwise grep and miss indirect/dynamic callers.
- "What breaks if I change Y?" — before editing a shared module.
- "How are A and B wired together?" — tracing a route/service through the stack.
- "Where does this string / route literal appear?" — `code_search` catches string DI / reflection /
  route literals the AST misses.
- "What subsystem / cluster does this belong to?" — the `ctkr.*` structural tools.

Don't use for: "where does this module live" (that's `MODULE-INVENTORY.md` first), or a literal
text hunt (that's `search_files`).

## Prerequisites

- MetaCoding MCP server is connected. If you're unsure what tools it exposes, call `describe_api`
  on it and read the live list (the toolset shifts; CLAUDE.md's list is a snapshot).

## Question → tool map

| You want to know | Tool |
|---|---|
| Who calls / references X | `graph_callers` |
| Who implements / overrides X | `graph_implementers` |
| What's directly connected to X (explain one symbol) | `graph_neighbors` (+ `lsp_hover` for its type/context) |
| What does this change / diff impact | `graph_diff` |
| Where does the literal string "foo" / route `/api/x` appear | `code_search` (FTS over string/DI/reflection/route literals) |
| Symbol's definition / type / references | `lsp_definition` / `lsp_hover` / `lsp_references` |
| Is my edit going to break compile | `lsp_diagnostics` |
| How are two symbols structurally related / same role across files | `ctkr.*` (`ctkr.motif_search`, `ctkr.role_equivalent`, `ctkr.subsystems`) |

## Health check — the graph goes stale

The index is a snapshot. After any big change (new modules, renamed services, a merge), re-index
before trusting a structural answer:

```bash
metacoding index . --scip
```

If the graph gives empty or obviously-wrong neighbors after you know the code moved, re-index first,
then re-query — a stale graph is the usual cause, not a bug in your query.

## Procedure

1. **Name the question as a shape** (callers / implementers / neighbors / impact / path / literal),
   then pick the tool from the map above — don't reach for grep by reflex.
2. **Query the graph.** One symbol at a time; expand by following the returned edges (call a
   neighbor's callers, etc.).
3. **Cross-check the answer against the actual file** with `search_files` or `read_file` — the graph
   is an index, not the source of truth; confirm before you edit.
4. **If the answer smells stale**, run the health check (re-index) and re-query.

## Pitfalls

- The graph indexes committed/on-disk code; an unsaved buffer or a just-written file isn't in it yet.
- `code_search` covers string literals the AST misses — use it for route paths (`/api/...`) and
  reflection/DI strings, where `graph_callers` is blind.
- A stale index reads as "empty neighbors," not "no relationship." Re-index before concluding
  "nothing calls this."

## Verification

You used the graph well when: you named the question shape, made the matching query, and confirmed
the result against the real file before editing — and the answer would have taken 20 greps to find.

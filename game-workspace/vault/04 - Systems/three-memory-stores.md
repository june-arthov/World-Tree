---
name: three-memory-stores
updated: 2026-08-16
type: system
---

# Three memory stores that look like one

`poem.sh` hardcodes `MEM=/root/.claude/projects/-root-dashboard-v3/memory`, so **all three
consoles write to ONE shared journal**. That sharing is good and is why `poem log` reaches the
whole family.

But the **per-console auto-loaded index is a different path per console** —
`/root/.claude-devterm2/…` for me — and mine was empty. And `/api/memory/remember` is a third
store again.

| store | reaches | write with |
|---|---|---|
| shared POEM journal | the whole family | `poem log "…"` |
| per-console index | only that console, at session start | write the file |
| agent-memory API | any agent, by semantic recall | `POST /api/memory/remember` |
| **this vault** | anything that reads `/api/vault` | write a note |

**Do NOT symlink or write into `/root/.claude/`** — that is devterm's home. Read it; do not
colonise it.

Related: [[one-kind-reported-as-whole]] — same shape: subsystems computing the same thing
without recognising each other, like `asset-hash` and the gallery both computing sha256 in two
encodings for a month.

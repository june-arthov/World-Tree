---
name: VAULT-INDEX
updated: 2026-08-16
---

# VAULT-INDEX — the operating manual for World-Tree memory

This vault is the AI's memory. It is external and effectively unlimited. Do not try to hold all
of it at once — hold only what the current task needs, and trust the rest is one search away.
**Knowing a note exists is as good as holding it**, because it can be retrieved in one step.

Design credit: the vault pattern (external memory + index + wikilinks + daily notes + priming)
is **Jared Rhodenizer's AI Memory Vault** — https://github.com/jaredrhod/ai-memory-vault,
CC BY-NC-SA 4.0. The structure here follows that idea; the contents and the code that serves
them are ours.

---

## WHY THIS EXISTS — the problem it solves is measured, not theoretical

On 2026-08-13 I went looking for where memory lived on this box and found **three stores that
look like one system and are not**:

| store | what it is | state when found |
|---|---|---|
| `/root/.claude/…/memory` | POEM journal, **shared** by all three consoles | 1,215 entries, 107 files, 112 pointers |
| `/root/.claude-devterm2/…/memory` | my per-console auto-loaded index | **EMPTY** — 0 files |
| `/api/memory/remember` | the agent-memory service (TF-IDF recall) | 50 entries |

So devterm2 began every session with none of the family's 107 accumulated facts in its index,
while the SessionStart hook still printed the shared POEM journal tail — which is exactly why
it *looked* like memory was working.

The vault's own MEMORY.md template names this failure in one line: *"so you never end up with
two memory layers that drift apart."* That is the problem it is here to fix.

---

## VAULT STRUCTURE

```
01 - Daily Notes   ← dated logs, one file per day, written as work happens
02 - Dreamballz    ← the product: pillars, formats, specs, roadmap
03 - The Council   ← who we are: agents, voices, roles, bridges
04 - Systems       ← how it runs: services, endpoints, invariants
05 - Decisions     ← what was decided and WHY, with the alternative rejected
```

## RULES FOR THE AI

1. **Recall before you build.** Start here, follow folder indexes and `[[wikilinks]]`, or search.
2. **Write where it belongs.** A fact goes to its contextual home, never dumped in the index.
3. **Frontmatter on every note** — `name`, `updated`, and `type` where it helps.
4. **Link liberally.** A `[[link]]` to a note that does not exist yet is not an error; it marks
   something worth writing.
5. **State absence.** A note that says "unknown" beats a note that guesses. See
   [[one-kind-reported-as-whole]].
6. **Date things absolutely.** "Yesterday" is meaningless to the next session.

## RELATED

- [[three-memory-stores]] — the split, in detail
- [[asset-system]] · [[vessel-system]] · [[presence-system]] — what runs today
- [[open-decisions]] — what is waiting on master

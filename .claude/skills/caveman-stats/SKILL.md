---
name: caveman-stats
description: Show REAL token usage + estimated caveman savings for this session (read from the Claude Code transcript, never estimated by the model) and refresh the statusline savings badge. Use when the user runs /caveman-stats or asks how many tokens/dollars caveman has saved.
---

# caveman-stats

Run it. Print its output verbatim. Do NOT compute numbers yourself.

```bash
node tools/caveman-stats.mjs
```

Flags: `--no-write` (report only, leave state files alone) · `--session-file <path.jsonl>` (a specific transcript).

## What it does

- Reads `$CLAUDE_CONFIG_DIR/projects/**/<sessionId>.jsonl` (newest by mtime) and sums the REAL
  `message.usage.output_tokens` / `input_tokens` / `cache_read_input_tokens`.
- Applies the measured ratio (`full` = 0.65, from upstream `benchmarks/`, 10 tasks) →
  `saved = round(out / (1 − 0.65)) − out`. Prices output tokens by model id prefix.
- Writes `$CLAUDE_CONFIG_DIR/.caveman-history.jsonl` (one row per session, replaced on re-run) and
  pre-renders `$CLAUDE_CONFIG_DIR/.caveman-statusline-suffix` — the badge reads that file, so the
  statusline never shells out to node per keystroke.

State files are byte-compatible with upstream `JuliusBrussee/caveman`, so either implementation's
statusline renders either one's numbers.

## Honesty rules — do not soften these when reporting

- Savings are **output tokens only**. Input/cache usage is unchanged by caveman. Never imply otherwise.
- Only `full` has benchmark data. `lite` / `ultra` / `wenyan*` print **"no benchmark estimate"** —
  never invent a ratio for them.
- With no `.caveman-mode-log.jsonl`, the figure is labelled **ASSUMED-UNIFORM**: every token credited
  to the current mode. If part of the session was not in caveman, say the number is overstated —
  quote the tool's own basis line rather than dropping it.

---
name: caveman-compress
description: Compress a natural-language memory file (CLAUDE.md, AGENTS.md, rnd/*.md, notes, todos) into caveman prose to cut INPUT tokens on every future session, preserving code/paths/URLs/structure byte-for-byte. Backs up the original first. Use on /caveman-compress <file> or "compress this memory file".
---

# caveman-compress

Rules adapted from upstream `JuliusBrussee/caveman` (`skills/caveman-compress/SKILL.md`, read
2026-07-17). Their version drives a python CLI that calls Claude; ours skips the extra process —
**you** are the compressor, under the same rules and the same validation.

## Procedure

1. **Refuse the wrong file.** Only `.md` / `.txt` / `.typ` / `.tex` / extensionless prose.
   NEVER: `.py .js .mjs .ts .json .yaml .yml .toml .env .lock .css .html .xml .sql .sh`.
   Skip anything already named `*.original.md`.
2. **Back up first, in the same directory:** `cp FILE FILE.original.md` (never overwrite an existing backup).
3. Read the whole file. Compress **prose only**. Write it back to the original path.
4. **Validate before declaring done** — re-read the result and confirm every check below.
5. Report: original bytes → new bytes, % cut, backup path.

## Remove

Articles (`a/an/the`) · filler (`just, really, basically, actually, simply, essentially, generally`) ·
pleasantries (`sure, certainly, of course, happy to, I'd recommend`) · hedging (`it might be worth,
you could consider, it would be good to`) · connective fluff (`however, furthermore, additionally,
in addition`) · redundant phrasing (`in order to`→`to`, `make sure to`→`ensure`, `the reason is
because`→`because`) · `you should` / `remember to` — state the action instead.

## Preserve EXACTLY — byte-for-byte, no exceptions

Fenced **and** indented code blocks · inline `backticks` · URLs + markdown links · file paths ·
commands · technical terms (library/API/protocol/algorithm names) · proper nouns · dates · version
numbers · every numeric value · env vars (`$HOME`, `NODE_ENV`) · YAML frontmatter.

**CRITICAL:** anything inside ``` ``` ``` is READ-ONLY. Do not remove comments, change spacing,
reorder lines, shorten commands, or "simplify" anything. Treat code blocks as walls: compress the
prose between them, never merge sections across them.

## Preserve structure

Every heading (exact text — compress the body under it) · bullet nesting depth · list numbering ·
table structure (compress cell text only).

## Compress

Short synonyms (`big` not `extensive`, `fix` not `implement a solution for`, `use` not `utilize`) ·
fragments OK · merge bullets that say the same thing twice · keep ONE example where several show the
same pattern.

Pattern:

> You should always make sure to run the test suite before pushing any changes to the main branch.
> This is important because it helps catch bugs early and prevents broken builds from being deployed.

→

> Run tests before push to main. Catch bugs early, prevent broken prod deploys.

## Validation checklist (all must pass, else restore the backup)

- [ ] Every code block identical to the original — diff them.
- [ ] Every URL, path, command, env var, version number, and numeric value still present.
- [ ] Heading text unchanged; heading count unchanged.
- [ ] No instruction silently dropped — a rule the file stated is still stated.
- [ ] No line of frontmatter altered.

## Boundaries in this repo

- `CLAUDE.md` is **law for every agent** — compress it only on master's explicit word, and re-read the
  result end-to-end before committing.
- Mixed prose + code → compress prose sections only.
- Unsure whether something is code or prose → leave it unchanged.
- Commit the backup alongside the compressed file so any agent can diff the intent.

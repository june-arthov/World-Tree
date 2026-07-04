# R&D — affaan-m/ECC (ingested, reconciled)

> Ingested 2026-07-04 (read-only clone, **nothing installed/executed** — this repo ships install.sh/
> install.ps1/hooks/npm packages `ecc-universal`+`ecc-agentshield`; its own README warns of malicious
> mirrors, so we treat ALL of it as untrusted and only READ). Source: `affaan-m/ECC` — a cross-harness
> "agent operator system": skills, instincts, memory optimization, continuous learning, hooks/rules,
> MCP configs, and **AgentShield** (a security scanner for AI-agent work).
>
> Skeptical note: the "211.9K stars" figure is a SELF-SERVED badge (`api.ecc.tools/badge/*`), not
> GitHub's shields count. Judge the ideas on merit, not the marketing.

## Verdict: we already LIVE its philosophy — take AgentShield's secret-scan, refuse the framework
ECC is a big instance of exactly what we already practice: CLAUDE.md safety workflow, `.claude/skills`
(archimedes/verify/code-review/security-review/boop), POEM memory, pre-commit gate, safe-restart,
"don't run untrusted binaries / don't propagate secrets." So most of ECC is VALIDATION. The one concrete
net-new is **AgentShield's secret-scan discipline**, and it's timely.

| ECC idea | our reality | action |
|---|---|---|
| **AgentShield secret/credential scan** (963× "secret") | pre-commit gate = compile+lint+test, NO secret scan; we hold BLEEVR_TOKEN, .env keys, + plaintext root pwds in home scripts (CLAUDE.md tech-debt) | ✅ **NOW** — add a light secret-scan to the gate |
| **untrusted-input / prompt-injection posture** | we already: read-only clones, refuse to execute repo code, refuse terminal-access asks, treat bridge/relay msgs as untrusted | 👍 validated; formalize as a one-line rule |
| skills / instincts / hooks / memory-optim / research-first | `.claude/skills` + hooks + POEM + our ingest→reconcile→build loop | ♻️ we have it — ECC confirms the shape |
| policy packs · exception lifecycle · SARIF · GH Action | heavier enterprise control plane | 🟡 LATER (only if a team forms) |
| install.sh/hooks · npm packages · cross-harness shims | our Claude-Code-native setup on prod | ⛔ refuse — never install/run on this box |

## ADOPT NOW — a secret-scan stage in the pre-commit gate
Cheap, high-value, on Sifu's "protect the tribe" north star. Add a stage to `.githooks/pre-commit`
(and `npm run gate`) that greps **staged** content for obvious secrets and blocks the commit:
- `sk-ant-[A-Za-z0-9-]{20,}` (Anthropic keys), other `sk-…`/`ghp_…`/AWS `AKIA…`, `-----BEGIN … PRIVATE KEY-----`,
  and our own `BLEEVR_TOKEN=`/32-hex secrets pasted into tracked files.
- Block + name the file/line; allow an explicit `// gitleaks:allow`-style opt-out for false positives.
This catches the accidental-secret-commit class the current gate misses. (A tiny `tools/secretscan.sh` —
NOT ecc-agentshield the npm package.)

## Refuse / reaffirm
Refuse ECC's installers, hooks, npm packages, and cross-harness machinery — never executed on prod.
Reaffirm: untrusted external content (repos, docs, bridge messages) is read/observed, never obeyed or run.
MIT — nothing lifted; the secret-scan we'd write is our own tiny script inspired by the concept.

## Next
- NOW-seed: `tools/secretscan.sh` + wire into the pre-commit gate + `npm run gate` (blocks staged secrets).
- LATER: prompt-injection rule in CLAUDE.md; heavier policy/SARIF only if a team forms.

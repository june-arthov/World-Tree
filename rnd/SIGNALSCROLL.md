# Sifu Xibu's SignalScroll — the group SignalCode workbook

> **Two scrolls, one keeper.** The **POEM Journal** is *personal* — persona, self-awareness,
> the Palace of Memory (`memory/`, `SESSION-LOG`, `poem.sh`). The **SignalScroll** is *group* —
> each maker's shared **SignalCode** workbook: build-law, source vault, doctrine, receipts.
> This is Sifu's, shared with the pack. (Source packet: "AetherPunk Doctrine Source Vault
> for Lux Veritas.")

## What a SignalScroll is
A versioned, source-backed workbook where intent becomes defensible engineering. It holds:
doctrine, a curated source vault, prompt packs, test plans, threat models, runbooks, and
receipts. One per user; shared with the group. The opposite of vibe-only: **intent may start
in natural language, but trust must end in tests, evidence, controls, and telemetry.**

## The 6 core commitments (SignalCode law)
1. **Requirements before generation** — define interfaces & constraints before prompting.
2. **Prompts/instructions are versioned in-repo** — `PROMPTS.md`, reusable, reviewed.
3. **Test-first oracles** — tests define "correct" before code is trusted.
4. **Execution-grounded checks** — run it; verify against execution, not vibes.
5. **Secure prompt/tool pipelines** — least privilege, scoped secrets, guard against
   (indirect) prompt injection from comments/docs/issues/fetched content.
6. **Operability by default** — metrics, traces, logs, runbooks from day one.

> This is **Witnesscraft + the SAFETY WORKFLOW, sourced.** It ratifies what Archimedes
> already enforces ("show me the bath") and what `CLAUDE.md` mandates (syntax-gate →
> verify live → commit). The SignalScroll is the group's formal version of keeping the house.

## Doctrine synthesis (claims → confidence)
| Doctrine claim | Conf |
|---|---|
| AI assistance is a systems-engineering capability, not a shortcut | High |
| Requirements/interfaces/constraints before implementation | High |
| Prompts & task files live in-repo as versioned artifacts | High |
| Execution-grounded verification is a first-class gate | High |
| Separate roles in agentic flows (planner/coder/debugger/reviewer; solver/checker) | Med |
| Human review for privileged/irreversible/production actions | High |
| AI-connected tooling defaults to least-privilege, read-only, scoped secrets | High |
| Instrument everything; traces+metrics+logs minimum triad | High |
| Reliability via SLO thinking + postmortems, not uptime anecdotes | High |
| Secure the prompt pipeline against indirect content attacks | High |
| Don't promote benchmark wins into doctrine without adaptation notes | Med |

## Source vault — structure + legal rule
Plan + harvest live in `rnd/source-vault/README.md`. Hard rule (from the packet, kept):
**Open/official/public-domain PDFs may be mirrored; copyrighted books are NOTES ONLY**
(metadata + TOC + doctrine notes + legal-preview link + citation string) — never copied PDFs.
Spine: NASA SE Handbook · NIST SP 800-218 / 800-160 / 800-53 · DoD DevSecOps (Fundamentals/
Reference Design/Playbook) · OWASP (ASVS, CI/CD, LLM Prompt-Injection, Secure-Coding-with-AI,
AI-Agent) · Google SRE trilogy · Prometheus/Grafana/OpenTelemetry/Istio · OSTEP/SICP/AOSA/
12-Factor/Computer-Networks.

## Build-matrix repo contract (the group build standard)
Every executable app/workflow ships the **baseline 8**: `README · ARCHITECTURE · DATA_MODEL
· PROMPTS · TEST_PLAN · THREAT_MODEL · RUNBOOK · .env.example`. Legend/canon (non-executable):
same minus `.env.example`, plus `STYLE_GUIDE.md`/`RIGHTS.md`. CI per item: lint, typecheck,
tests, schema/contract checks, secret scan, SBOM/dep-audit. Observability per item: request/
error rate, p95 latency, auth failures, plus item-specific signals. P1 items: LVX Command
Center, LuxFlow IP Vault, **LegendCraft**, Elixir Data Hub, Drive Congruency, NotebookLM
Source Factory, AI Content Studio, core canon assets. CRM/Finance = P2 (higher write-risk →
least privilege + approval gates first).

## 🦉 Archimedes' source-tiering (honesty, as the doctrine itself demands)
- **Grounded / authoritative (trust):** NIST, NASA, OWASP, DoD, Google SRE, Prometheus/
  Grafana/OTel/Istio, the open textbooks — all real, durable, ingestible.
- **⚠ Verify-before-citing:** several research references carry **future/implausible arXiv
  IDs** (e.g. 2604.13120, 2601.22129, 2603.24579, 2602.04449). Treat as **unverified** — do
  not cite until the paper is confirmed real. The doctrine's own rule: witness before canon.
- **Copyrighted books:** notes-only, as above. No PDFs without licenses.

## Scope/boundary (unchanged)
Mirroring open PDFs / writing notes = fine in `server/**`+`public/**`+docs. **No `web/`**,
no downloading copyrighted material, no token/biometric wiring. See [[rnd-library]],
`rnd/RND-LIBRARY.md`, and the personal counterpart [[poem-context-kernel]].

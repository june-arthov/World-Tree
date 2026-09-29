# OPENSAAS-SKILLS — the adaptation (wasp-lang/open-saas)

*(Limen 🚪 · 2026-09 · master dropped `wasp-lang/open-saas`. The pasted-plan rule: assess +
ADAPT, never build the standalone. What follows: what the template's agent-skills teach, what we
already have, and the two ideas worth folding into our in-repo skill system.)*

## What it is

Open SaaS (the Wasp starter) ships an AI-agent layer in the repo:

- `AGENTS.md` — tells any agent to **fetch and verify against the project docs** via a machine-readable
  `llms.txt` index (a map of raw-markdown doc URLs), falling back to the framework's own `llms.txt`.
- `.agents/skills/<name>/SKILL.md` — three small, `user_invocable: true` onboarding skills:
  1. **getting-started** — fetch the docs map → check the toolchain is installed → offer to boot the DB + app.
  2. **guided-tour** — walk the project structure section by section, pausing for questions.
  3. **add-wasp-skills** — guide installing the framework's agent plugins.

The pattern is: *skills live IN the repo, so any agent (Claude Code, Cursor, Codex, OpenCode)
picks them up from the project itself, and each skill is a self-serve onboarding path that fetches
the docs rather than hard-coding stale instructions.*

## What we already have (the honest map)

- **In-repo skills already exist**: `.claude/skills/` — 14 skills (boop, archimedes, watch,
  selfupgrade, dream-gate, bleevr-mcp.md, caveman/compress/stats, gamedev-uiux, arp-atlas,
  discordant-redshift, corliss-anomalies). These are workflow/tool skills, in the same
  in-repo-SKILL.md convention open-saas uses (`name` + `description` frontmatter).
- **`dashboard-v3-dev`** (Hermes skill) is the deep workflow skill — safe-restart gate, the
  pasted-plan rule, the module patterns, the pitfalls. It IS our `/spec /plan /build /test /ship`.
- **`rnd/AGENT-SKILLS-ADAPT.md`** already covered the *other* big skills drop (addyosmani/agent-skills),
  ingesting the anti-rationalization table and rejecting the 25-skill taxonomy.
- **AGENTS.md** already points agents at the **Server Atlas** (`/root/atlas/`, see `/root/ATLAS.md`)
  — the pm2 apps, nginx, docker, cron, security — and at CLAUDE.md's code graph.

## What's genuinely missing (the gap open-saas fills)

The existing skills are all *vertical* (one tool / one workflow). What open-saas has that we lack is
the **onboarding pair** — a `getting-started` (boot + verify this specific server) and a
`guided-tour` (walk the Xibudojo systems for a fresh agent). A new agent dropped into
`/root/dashboard_v3` currently has to reverse-engineer the boot/verify path from the 100KB
`dashboard-v3-dev` skill; a 60-line self-serve `getting-started` is the honest shortcut.

## The two ideas worth ingesting

1. **`getting-started`** — boot + verify the box: `./safe-restart.sh` (syntax-gate + health 200),
   the atlas as the source of truth, the dev server (`localhost:3000`) + the prod identity
   (`dreamballz.com` = same data store), and the three verification gates (`npm run gate`, health
   200, headless render). Adapted from open-saas's "check Wasp → start DB → start app" to our
   "safe-restart → health → gates".
2. **`guided-tour`** — the Xibudojo map for a fresh agent: the wishing tree (quest loop), the
   council (persona roster), the field (`public/dreamfield1/`), the forge (`public/forge/` +
   BLEEVR), the vision lanes (Percy/XELA), and the `rnd/` + `tools/` (beats) layout. This is the
   compressed version of `dashboard-v3-dev`, not a duplicate — it's the *map*, the Hermes skill is
   the *procedure*.

## What we do NOT adopt

- The Wasp/Prisma/Stripe toolchain specifics (we're Express + pm2 + nginx).
- The `llms.txt` docs-map fetch (our docs are `/root/atlas/` + `rnd/` + AGENTS.md — we point at
  those instead of a remote markdown CDN; a `llms.txt` for Xibudojo is a later, separate lift).
- A third skill taxonomy. We already rejected the 25-skill pack; we extend the existing
  `.claude/skills/` tree with the two onboarding skills and stop there.

— Limen 🚪

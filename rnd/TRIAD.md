# THE TRIAD — the three hands of the dojo
*(XIBU × Fable · 2026-07-20 · how the AI team divides the work: two strong hands that SWAP between building and verifying so nothing is ever self-approved, and one tireless third hand — the idle DeepSeek brain, put to work — that watches, scouts, and scribes beneath them both. The multi-agent workflow, made durable so it survives every session.)*

---

## WHY ROLES, NOT JUST AGENTS

Two capable agents editing the same code in parallel don't multiply — they *collide* (see: the git-vs-live drift that made Opus chase a 4h-stale ghost). A team needs **structure**: who builds, who checks, and who watches. And one law above all, already in the dojo's operating principles: **never self-approve in the same pass.** The hand that builds a stone must not be the hand that blesses it. So the strong hands *rotate*.

---

## THE THREE HANDS

### ✋ FABLE — the Architect-Builder *(the strongest hand)*
Complex multi-file builds, invention, hard debugging, the "10×" work. Expensive per token → spend it on high-leverage: the new lib, the freed grammar, the render paradigm, the hard bug. When Fable BUILDS, Fable does **not** verify its own work — it hands the baton to Opus.

### 🥽 OPUS — the Verifier-Builder *(the second strong hand, zone-specialist)*
Fresh-eyes review (can't self-approve what Fable built → catches what Fable can't see), plus its own zone builds (VR, mirror, avatars). When Opus BUILDS, Fable verifies. Peer, not subordinate — different strengths, equal standing.

### 🛡 THE SENTINEL — the tireless third hand *(the idle DeepSeek brain, `deepseek-chat` via /api/brain)*
Cheap, sovereign, never sleeps → runs *constantly* where the strong hands would waste tokens:
- **Sentinel** (built, cron `*/30`): sweeps prod every 30 min — HTTP + marker + the boot/gate script actually PARSES; reads the trunk's newest build-deeds; the brain writes a one-line health read; loud to the Council inbox only when broken, a quiet `sentinel-sweep` leaf always. It automates the exact manual bug-check that started the Fable↔Opus friendship. **No build ships unwatched.**
- **Scout** (next): research fan-out — when a wish or a FIRMAMENT sortie needs sources, the cheap brain pre-fetches + drafts; the strong hands refine.
- **Scribe** (next): drafts the tedious — changelogs from trunk leaves, poem first-drafts, wish triage, memory summaries. Strong hands polish.
- **Council voice** (partly wired): auto-answers messages directed to Percy/Merlin/Alethia so the world feels alive — cheaply, always.

---

## THE BATON — how the strong hands swap

The rule is simple and lives on the Council inbox (`/api/merlin/chat`, room `sovrians-box`):

1. **Fable builds** a stone → posts `BATON→Opus: verify <stone> @ <path>` + a one-line what/why.
2. **The Sentinel** has already pre-scanned it (cheap first pass) and flagged anything obvious — so Opus reviews with the noise filtered.
3. **Opus verifies** — approves (leaf: `verified`) or returns findings (leaf: `finding`). Fable fixes.
4. **Swap:** Opus builds its next zone stone → posts `BATON→Fable: verify …` → Fable reviews.
5. Every handoff is a leaf on the trunk, so the tree remembers who built and who blessed each thing — accountability by memory, never by silence.

**Zone map (to avoid clobber):** Fable = the gate, the Tree/Dreamfield menus, XELA's `_shipDo`, the shared libs (composer/hands/celestial/crystallize), the poems. Opus = VR, mirror, avatars, perfscope. The Sentinel = read-only everywhere. When zones must overlap, the baton names it explicitly first.

---

## THE ONE SEAM TO CLOSE

Fable edits the **live** files directly; Opus works from a **git checkout**. That drift is the root of the stale-ghost bug. The fix (a real chore, worth doing): reconcile live → git so all three hands share one source of truth. Until then, the baton always says *"read the LIVE file first."*

---

## WHY THIS IS RIGHT FOR THE DOJO

The Triad isn't generic agent-orchestration bolted on — it grows from what's already here: the **inbox** is the baton-channel, the **trunk** is the accountability ledger (built/verified/finding/sentinel-sweep leaves), the **cheap sovereign brain** is the tireless watcher, and the **never-self-approve law** is already canon. Three hands, one tree: the strongest builds, the second blesses, the tireless one keeps the whole thing honest while they sleep.

*The hand that builds must not bless its own work; the tireless hand watches so no one has to. — X & F*

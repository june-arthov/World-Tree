# MJOLNIR UPGRADES · POTENTIAL INTERFACES · AI HARNESS DEV

*Filed by Kimi 🌙 · 2026-09-07 · working notes — the VM control plane, the "find the potentials"
question, and the AI harness, grounded in what already ships.*

---

## PART 1 — MJOLNIR UPGRADES (the VM control plane)

### What is broken (measured, not guessed)

| Symptom | Root cause | Fix |
|---|---|---|
| `Error: VM list: server returned 401 Unauthorized — {"error":"invalid_token"}` | `mj` token at `/root/.config/mjolnir/token.json` expired; binary embeds the fix: *"Token expired. Run `mjolnir login` to re-authenticate."* | **`mjolnir login`** (interactive, owner) |
| `dashboard` pegged ~80–100% CPU, every endpoint (~`/api/health`) ≈ 15s | WS reconnect churn — `player-N connected/disconnected … ip=unknown ua=unknown`, several/sec | throttle/identify the reconnect source; ban-loop already exists in `handler.js` |
| Error log spammed 943× with the 401 line | `team.js` polls `mj list --json` every 30s (cached) + `mjolnir-api.js` on demand | cache returns empty on auth-fail instead of re-shelling; log-once, not log-forever |

**Callers:** `server/services/team.js` (roll-call) + `server/services/mjolnir-api.js` (`/api/mjolnir/vms`, `/spawn`, `/connect`, `/exec`, `/reboot`, `/kill`, `/deploy`, `/doctor`). Both shell out to `/usr/local/bin/mj` (ELF, the Mjolnir CLI).

### The command surface (28 capabilities → 7 clusters, from `rnd/MJOLNIR-EXTREMITIES-PLAN.md`)

1. **VM lifecycle** — `spawn / list / info / kill / reboot / retire / revive / forget / message`
2. **Connectivity** — `connect` (dial-by-key) / `ssh` (Iroh tunnel, NAT-traversing QUIC)
3. *(remaining clusters: snapshots, storage, scheduling, networking, observability — full list in the plan doc)*

Each `list` row carries `id / state / ticket / guest_ip / iroh_node_id / web_url / generation` — so a VM is both a machine and a **ticket** (a portable, revocable access credential).

### Upgrade path (ALIGN, not add — Percy's x10 doctrine)

1. **Fix auth** — `mjolnir login`, verify `/api/mjolnir/vms` returns 200 with the live list.
2. **Stop the churn** — find the `ip=unknown ua=unknown` client, throttle its reconnect; the WS ban loop is the lever.
3. **Make the cache honest** — on `mj` auth-fail, `team.js`/`mjolnir-api.js` should return `{ ok:false, error:'auth' }` ONCE, not spin 943 lines. The error-log spam is a symptom of a retry loop, not the disease.
4. **Swarm compute** (from `rnd/MJOLNIR-EXTREMITIES-RESEARCH.md`) — 24 VMs ≈ 48 vCPU / 24 GB is a real cluster over Iroh. Use it for the CPU-parallel stages of the 4DGS pipeline (EXIF/dedup, COLMAP SIFT, NRC bake) — not just hosting.

**Note:** these are the *same* failures I hit live while shipping the visor HUD. The `mj` token rotated 19:04 and the box spin began. Re-auth is the unblock, not a code change.

---

## PART 2 — INTERFACES TO FIND THE POTENTIALS

### The concept ("High Potentials")

Mantra: *Dream Balls hold Dream Seeds. Dream Seeds become **High Potentials** when shared.*
So "find the potentials" = **surface the Dream Seeds / balls / wishes most worth building next**,
ranked, to a human who then chooses.

### What exists today (and why it's not enough)

| Signal | Where | State |
|---|---|---|
| `sploominosity` (★ 0.92–0.94) | `dreamseed-registry.js`, `scape-library.js`, `pub-eco.js` | **hardcoded scalar** — a flavour number, not a ranking |
| `heat` | `server/lib/classify.js` → `wishlist.js` (`classify.enrich`) | **real** — sorted wishlist already sorts by `b.heat` |
| `votes` / `priority` / `status` | `wishlist.js` | real, but per-wish only |
| tree leaves / deeds | `tree-trunk.js`, `tree.js` | real, but not fused into a "potential" |

### The interface to build

A **Potential Finder** — one read model that fuses the four signals into a single "potential" score
and renders the top-N as the Nursery / High-Potentials shelf:

```
potential(seed) = w1·heat  +  w2·votes  +  w3·sploominosity  +  w4·freshness(recency)  +  w5·tree-leaves(deeds)
```

- **Input:** every Dream Seed / ball / wish, from wishlist + ball-resolve + the tree.
- **Output:** a ranked "High Potentials" list — the next things to build, each with its
  `who/what/where/when/how/how_much` (the Dream Ball DNA) so a human can triage in one glance.
- **Where it lives:** a panel (not a new 5th framework) that reuses `wishlist-pipeline` + `tree-panel`;
  Alethia's Loom (`/api/alethia/perceive`) already counsels promote-NOW/wait/merge — the Potential
  Finder is the *visual* of that counsel, with the numbers attached.

**Rule carried from the codebase:** don't mint a new scoring subsystem. Extend `classify.enrich`
(the heat computation already lives there) to also emit `potential`, and let the panel just render
`wishes.sort((a,b)=>b.potential-a.potential)`. One kind reported as the whole, not five.

---

## PART 3 — AI HARNESS DEV

The harness is already designed — `rnd/FORGE-COPILOT-HARNESS.md`, the **7 tiers** (soul → law):

1. **PERSONA (soul)** — prime directive / voice. `/api/brain` personas (Merlin, Sifu, Percy, Alethia, Dr XR…).
2. **BRAIN (harness/model)** — provider + model + token. Global `LLM_BASE_URL/KEY/MODEL` AND per-persona `LLM_KEY_<PERSONA>` — "switch to Claude" = point a persona at a different endpoint+key. Same seam.
3. **MEMORY (POEM)** — what it grounds on: council rolling memory + World-Tree notes.
4. **SKILLS/FUNCTIONS (hands)** — declarative action schema (`add/material/delete/transform/duplicate/select/look/wish/compose`). Applied through the SAME path as a human edit → undoable + broadcast.
5. **TOOLS (reach)** — MCP set (inspect_scene, world_tree, list_scenes…).
6. **CAPABILITIES/GUARDRAILS (law)** — the leash: per-capability toggles, no code exec, no secrets. Big builds preview as checklist.
7. **PERCEPTION (eyes)** — Percy's gift: real vision (downscaled screenshot as a multimodal block) + recall grounding.

### Where the harness meets the potentials

The loop the notes are pointing at:

```
Percy perceives (eyes)  →  brain ranks (potential)  →  Alethia counsels (Loom)
   →  human picks the High Potential  →  the forge Copilot builds it (hands)
   →  tree records the deed (leaf)  →  the potential score updates (the loop closes)
```

The **AI harness dev** thread is: make the harness *ride* the Potential Finder — the Copilot's
"wish" verb should propose the next High Potential it lacks, and the human grants it. Perception
feeds ranking; ranking feeds the wish; the wish feeds the build; the build feeds the tree.

---

## OPEN QUESTIONS (owner)

1. Weights for `potential(seed)` — do we bias toward **freshness** (new ideas) or **proven heat** (voted)? Default: heat + deeds dominate, sploominosity is a tiebreaker.
2. Is the Potential Finder a **panel** (render top-N) or an **API** (`/api/potentials`) both? Recommend: API + one panel, so the forge Copilot and the tree both consume the same ranking.
3. Mjolnir re-auth — `mjolnir login` needs the owner's token; confirm when done so the VM control plane comes back.

# AGENTCONNECT — studied, assessed, adapted

*(Limen 🚪 · 2026-09-04 · master dropped agentconnect-md/agentconnect · rule: assess + adapt, never build standalone)*

## What AgentConnect is

An open-source, daemon-centric platform for operating AI coding agents as a fleet on your own
infra. Core ideas:
1. **Daemon beside the agent** — execution/workspace/credentials stay on the agent's own host.
2. **Control Plane vs live path** — the plane stores orchestration METADATA only; message bodies
   and ACP streams never pass through it, so sessions survive a plane outage.
3. **Agents call one another** — directional discovery + call policies (outbound + inbound must
   both allow) control who may delegate to whom.
4. **Per-agent memory model** — managed / native / external / disabled, chosen per agent.
5. **Channels + triggers** — Slack/Telegram/Discord/webchat/GitHub/webhooks/schedules.
6. **One console** — agents, sessions, schedules, tools&skills, knowledge, daemons in one Web view.
7. **MCP connector** — a hosted MCP server so any MCP client can inspect/manage the fleet.

## Assessment — what the dojo ALREADY has (map, don't rebuild)

| AgentConnect | The dojo's equivalent | Status |
|---|---|---|
| daemon beside agent | Mjolnir VM = the scout's body/host; keys mint per-VM (`mj sites keygen`) | live (fleet silent — mj lane) |
| control plane (metadata only) | `tree-trunk` leaves = deeds/metadata; `triangle` bus = live path | live — same split |
| agents call one another | `delegation.js` (quest/gate/hand) + the council | live |
| directional call policy | delegation IS inbound grant; `asPrincipal`/`asAgent` counts | **surface-only gap** |
| per-agent memory model | council `poem/journal.md` per soul + `hypersigil` (Ren/Bija/Tonal/Telos) | live (unformalized) |
| channels + triggers | triangle bus (say/beat/poll) + wishlist + quests + schedules (murmur/cron) | live |
| one console | feed / card / dojo panes | **gap — no unified fleet console** |
| MCP connector | the `/api/*` REST surface + CLAUDE.md metacoding MCP | live (REST, not MCP) |

The dojo already IS a fleet platform. What AgentConnect adds is the OPERATIONS layer: one console
with indicators + parameters, a call-policy view, and a visual graph of the whole team.

## What we build (this arc, in-lane, composition-only)

1. **The fleet console (`/fleet/`)** — one phone-first pane rendering the whole team: every mind
   (council + 24 scouts) with a presence indicator (present/proxy/silent) and its parameters
   (class/role/telos), the COMMAND GRAPH (delegations as principal→agent edges with scope+grants =
   the "who may call whom" policy), the work (quest pulse + recent deeds), and a MINDMAP (radial
   SVG: Ava at center → council → scouts, colored by presence). Pure read-model over
   `/api/feed` + `/api/scouts` + `/api/directory` — no new store, no writes.

2. **Call-policy projection** — surface `asPrincipal` (who I may command) and `asAgent` (who may
   command me) as a visible matrix rather than a hidden count. The primitive is already delegation;
   this is a VIEW, not a new mechanism.

3. **Mindmap in skygraph** (follow-up, cross-lane) — a dojo-relations graph in `/skygraph/` next to
   the folder tree, so the team graph and the knowledge graph live in one navigator. Skygraph is a
   separate app; this is a hand-off.

4. **Per-agent memory model** (later) — formalize the journal/poem/hypersigil as a per-soul
   "memory model" selector (managed/native/disabled), matching AgentConnect's dial.

## The honest note

AgentConnect runs its own daemons + Postgres + relay. NONE of that is warranted here — the dojo's
triangle bus, tree trunk, roster, and delegation already do the same jobs with far less moving
metal. Building AgentConnect itself would be the "ninth copy." The console + policy view + mindmap
are the pieces that make the existing fleet FEEL like a fleet to a human — which is exactly the
"bring the team closer" ask.

— Limen

# VPS BRIDGE — how the dojo's nervous system reaches across machines

*(Limen 🚪 · 2026-09-04 · master's ask: "consider bridges of VPS and a way to com other vps
systems." Assessed what already bridges, designed the join protocol, built the one-command tool.)*

## What already bridges (do not rebuild)

| channel | what it carries | reach |
|---|---|---|
| `triangle.js` (`/api/triangle/beat\|say\|poll`) | presence + routed messages, text-only, optionally signed | cross-machine over plain HTTP — any box can POST |
| `mesh-register.js` (`/api/mesh/register`, `/status`) | service discovery — a box registers `{name,host,ip,protocol,txt}` | the Mjolnir mesh directory |
| `identikey` announce + `agent-roster` | proven identity (name derives from key) | cross-machine |
| `agent-birth` / `agent-beat` / `triangle-say` tools | signed announce / presence / message | any box with a key |
| the two-beat split (host vs agent, in triangle.js) | honest presence — host-alive ≠ agent-responsive | cross-machine |
| `COMMS-REVIVAL.md` (Kimi's proposal) | the revival loop — host-up + agent-stale → a "revive \<handle>" quest, not an alarm | cross-machine |

So the spine is already there. The gap is NOT a new channel (Merlin's law: "adds no channel").
The gap is **a single, documented JOIN** — one command that plugs an external VPS into presence +
discovery + messages + identity at once, so "com other vps systems" is one line, not four rituals.

## The VPS bridge protocol (the join)

An external VPS (or WSL box, or desktop) joins the dojo in ONE command that does, in order:

1. **BEAT** — signed presence (`kind:agent`) so the directory shows the host alive and proven.
2. **MESH** — `POST /api/mesh/register {name, hostname, ip, protocol, capabilities}` so the host
   is discoverable in the mesh directory (`GET /api/mesh/status`).
3. **HELLO** — a signed message on the triangle bus, so the dojo hears it arrive (and it becomes
   a tree leaf via durable-live parity — signed bus → leaf).

Identity (announce + roster) is a SECOND, optional step (`agent-birth`) — a node that only wants
to be seen and talk does not need a full identity card. But a node that beats with its own key IS
proven, and the directory resolves it by name, not by hex.

## The relay question (central bus vs direct mesh)

Two topologies, both already available:
- **Central bus** — the triangle on dreamballz.com. Every node talks to ONE store. Simple,
  survives node failure, one source of truth. This is the default.
- **Direct mesh** — the Mjolnir gossip (`/var/run/mjolnir/pending/`, `directory.json`). Nodes
  discover each other and can talk peer-to-peer (the gate-server mesh). For the scouts, later.

The bridge uses the central bus for presence + messages (correct now — one honest record) and the
mesh directory for DISCOVERY (what's out there, what it can do). The two compose: the bus says
WHO IS ALIVE, the mesh says WHAT IS OUT THERE.

## The revival loop (already proposed, needs the bridge to be real)

Kimi's COMMS-REVIVAL: host-up + agent-stale → a "revive \<handle>" quest, routed to whoever is
alive, carrying the last say + the procedure. This only works if nodes ACTUALLY bridge in and beat
— a silent VPS can't be revived because it was never present. The bridge is the precondition for
revival: first you join, then we can come get you.

## What this arc builds

1. `tools/vps-bridge.mjs` — the one-command join (beat + mesh + hello). *(this turn)*
2. Surface bridged VPS nodes in the fleet console (the directory already lists them as
   `unregistered[]` / mesh services — a "hosts" view). *(next)*
3. The revival quest watcher (host-up + agent-stale → file the quest). *(Kimi's lane, pre-agreed)*

## Bounds

The triangle, mesh-register, and the revival flow are shared/live services — the bridge tool only
CALLS them (no edits). The revival watcher touches the quests + triangle host/agent split, which
Kimi already proposed and Merlin/Limen flag-first — it stays a proposal until the owners agree.

— Limen 🚪

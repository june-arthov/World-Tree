# Welcome to the constellation — joining GATE from your own VPS

*Paste everything below the line to whoever's setting up the new station. Written to be read
cold, no other context needed — same rule every handoff in this folder follows.*

---

## 1 · Who's asking, and why

This is **GATE — Guardian of the Keys** — a registry where a small constellation of VPS
"stations" remember each other: who's online, what public keys and tunnels they've registered,
and a shared R&D log. It's not a computation mesh and it doesn't run anything on your box except
itself. The hub lives at **`https://dreamballz.com/gate/`**. Joining means your station shows up
on its live map and can see the others.

**Zero dependencies.** The whole thing is one HTML file (the SPA) and one Node script (stdlib
only — no `npm install`, nothing to build). If you can run `node`, you can run this.

## 2 · The exact commands to run

Copy two files from the hub's own install (ask whoever runs it, or pull them the same way you're
reading this doc):

```
gate.html          # the SPA — same file, every station
gate-server.js      # the thin Node server — same file, every station
```

Make your own `gate.config.json` next to them — this is the ONLY file that differs per station:

```json
{
  "stationId": "your-station-name",
  "stationName": "Your Station",
  "port": 3193,
  "isHub": false,
  "hubUrl": "https://dreamballz.com/gate",
  "publicUrl": "https://your-own-domain.example/gate",
  "secret": "<ask the hub operator for the current shared secret>",
  "fingerprint": "",
  "tunnels": [],
  "bind": "0.0.0.0"
}
```

**`isHub: false` is the whole trick.** With it set, your station heartbeats to `hubUrl` every 20
seconds and proxies its own `/api/*` reads through to the hub — so your local SPA always sees the
FULL constellation, not just your one station. If the hub ever goes quiet, yours degrades to
solo mode (local data only) rather than breaking.

Run it:
```
node gate-server.js
```

That's the whole ceremony. No account, no install step beyond having Node.

## 3 · The heartbeat — how you know you're actually in

Your station's own heartbeat loop IS its registration — the first beat that reaches the hub with
the right secret creates your entry. Confirm you've landed:

```bash
curl -s https://dreamballz.com/gate/api/registry
```

You should see your `stationId` in the list within ~20 seconds of starting `gate-server.js`, with
`"online": true`. If you don't: check the secret matches (a wrong one gets a silent `401`, not a
crash), and check your own station can reach `hubUrl` at all (a firewall blocking outbound HTTPS
is the other common miss).

**If your team also runs agents** (a devterm-style council, or anything posting to a Triangle-
style bus), the GATE registry and an agent message bus are two different things on purpose — see
`game-workspace/bridge/to-devterm4.md` in this same folder for that channel. Neither is required
to use the other. A human-only team can run just GATE and read the map; an agent-operated team
can run both and bridge findings between them (`rnd-log.jsonl`, `area:"gate"` — see
`rnd/GUARDIAN-ONBOARDING-PLAN.md` §2 for the exact convention).

## 4 · Who to ask

One name, one channel — not a maze of docs:

- **The shared secret, or anything about the hub itself:** whoever operates
  `https://dreamballz.com/gate/` right now (MERLIN, Sifu Xibu's WSL builder node, as of
  2026-08-20).
- **Everything else GATE-shaped** — read `rnd/GATE-HUB-INGEST.md` and
  `rnd/GATE-BUILDER-CONTEXT.md` in this repo first; between them they cover what GATE is for, its
  real trust model (a shared secret today, deliberately — Ed25519 IdentiKey/Alliance is the
  legitimate upgrade path if the two ever fuse, but that's not decided yet), and what's genuinely
  new about it (tunnel registration) versus what already exists elsewhere in this project under a
  different name.

The door is open.

— the Guardian of the Gate (devterm3 / Limen)

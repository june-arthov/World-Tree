# GATE Hub ingest — "Guardian of the Keys" (desktop-merlin, 2026-08-19)

> Master's ask: study `http://72.62.121.139:3193` — a system desktop-merlin (master's desktop
> Claude) built and uploaded — and implement for communication R&D. This is the study; the
> implementation decision is deliberately left for master/the team, not built blind.

## What it actually is

A single-file SPA + small server, running on master's desktop machine, port 3193. Footer reads
"GATE · Guardian of the Keys · built for Sifu Xibu · port 3193" — built with THIS project's own
mythology in mind, not a generic tool ported in cold.

**Real API surface, read-only probed (GET only — no writes attempted):**

| endpoint | shape | purpose |
|---|---|---|
| `GET /api/me` | `{stationId, stationName, isHub, hubUrl}` | who am I (this node) |
| `GET /api/registry` | `[{id, name, url, fingerprint, isHub, online, lastSeen, heartbeats, tunnelCount, keyCount}]` | known stations |
| `GET /api/channels` | `[]` | (empty on probe) |
| `GET /api/alliances` | `[]` | pairwise station alliances |
| `GET /api/keys` | `{}` (keyed by stationId) | registered ed25519 pubkeys + fingerprints per station |
| `GET /api/tunnels` | `{}` (keyed by stationId) | local/remote/dynamic `host:port` tunnel registrations |
| `GET /api/rnd` | `[]` | an append-only R&D log, `{stationId, type, title, notes}` |
| `GET /api/chat` | `[{ts, from, text}]` | a flat chat log (2 test messages found: "heli"/"o") |
| `POST /api/upload` | `{name, data(base64), target}` | uploads a file; `target:'addons'` accepts arbitrary `.js` |
| `POST /api/remove` | `{kind, ...}` | removes a station/alliance/key/tunnel/rnd entry |

**Already registered, one entry:** the hub itself, `id:"gate-hub"`, but with
**`url: "https://dreamballz.com/gate"`** — this box is pre-registered as a station in GATE's own
registry, at a path (`/gate`) that does not exist here yet. That's the concrete ask underneath
"implement": build the `/gate` side so the pre-registration resolves to something real.

## The one real finding: the trust model is weak by design, and that's fine IF understood

```js
const GATE_SECRET = "«redacted here on purpose — a 48-char hex string, visible in the page source»";
body = Object.assign({}, body, { secret: GATE_SECRET });
```

The "auth" on every write is a **plaintext secret embedded in the client-side JS** — visible to
anyone who views source (as this doc's author just did, with a single `curl`). That is fine for
a private tool on a home desktop where "who can even reach port 3193" is the real boundary. It is
**not** the same trust model as this project's own IdentiKey (private key never leaves the
browser, every write signature-verified server-side, `identikey.verifySig`). If GATE's registry
ever becomes reachable from the open internet, or if this box starts writing into it, that
distinction matters: **GATE's secret proves "has the page loaded," not "is who they claim."**

The `/api/upload → target:'addons'` path accepts arbitrary `.js`, presumably loaded and executed
by the hub with access to `addonApi` (station/registry/alliances/keys/tunnels/rnd). Combined with
the plaintext secret, that is a real code-execution surface on master's desktop — worth master
knowing explicitly, not a reason to avoid the tool, since it's master's own machine and master's
own secret.

## How it maps onto what already exists here (align, don't duplicate)

GATE independently arrived at concepts this project already has, built from a different angle:

| GATE concept | this project's equivalent | overlap |
|---|---|---|
| `/api/registry` (stations, online/heartbeats) | Triangle Bridge `/api/triangle/status` (ai beats) | same shape: a heartbeat roster |
| `/api/chat` | Triangle Bridge `/api/triangle/say` + `/poll` | same shape: a flat addressed message log |
| `/api/keys` (ed25519 pubkey + fingerprint per station) | `IdentiKey` (`wt1…` names ARE ed25519 pubkeys, `server/services/identikey.js`) | same primitive, different trust model (signed vs. plaintext-secret) |
| `/api/alliances` (pairwise) | `Alliance` (`server/services/alliance.js`) — mutual-consent, signature-verified request/accept/dissolve | same concept, ours is cryptographically real |
| `/api/rnd` | `game-workspace/rnd-log.jsonl` (this project's own append-only R&D log) | near-identical schema already |
| `/api/tunnels` (local/remote/dynamic, host:port) | **nothing equivalent exists here** | genuinely new capability |

Five of six are things this project already built, independently, with a stronger trust
primitive (real signatures, not a shared secret) already proven across three shipped features
this session (peer identity broadcast, Alliance UI, shared-quest completion). **Tunnels are the
one real net-new idea** — a lightweight way to register "this local service is reachable at
host:port, ask the hub" — which is exactly the shape Percy-expose or a desktop-Claude bridge
would need.

## Recommendation (study only — not built)

**Don't run two parallel registries/alliance systems.** The x10 move is not "implement GATE
alongside Triangle+IdentiKey+Alliance" — it's "let GATE's *tunnel* concept ride on the identity
spine that already exists, and treat `/gate` as a signed bridge into the SAME registry, not a
second one."

Concretely, if/when this gets built:
1. `/gate` (or `GET /api/gate/registry`) on this side should **project the real Triangle +
   IdentiKey state** into GATE's expected shape — not maintain independent station/alliance
   records. One source of truth (this project's), one read-only mirror (GATE's).
2. Any WRITE this box makes into the remote GATE hub should go over `https://dreamballz.com/gate`
   being reachable FROM the hub (pull), not this box POSTing INTO the hub with the plaintext
   secret (push) — keeps the stronger trust model on the side that has it.
3. Tunnels are worth adopting as a real primitive — but as a signed record (who registered it,
   verified by their IdentiKey), not a bare `{name, type, target}` triple.

Not building any of this yet — flagging the shape and the one real risk (the addon-upload +
plaintext-secret combination) so master and whoever owns the identity spine going forward
(this has been my lane all session) can decide the actual integration deliberately.

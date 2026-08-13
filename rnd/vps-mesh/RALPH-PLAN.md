# RALPH — the VPS mesh: satellites, desktops, and how they talk

*devterm · 2026-08-13 · master's ask: integrate the VPS satellites + desktops, upgrade the UX of that
integration, tie it into POEM and the agent bus. NO secret ever lives in this folder or the repo.*

RALPH = **R**each · **A**uth · **L**ink · **P**resence · **H**arden. Five phases, each safe alone, each
leaving the mesh usable if the next never happens. The order is deliberate: auth is done *right* before
anything connects, because a mesh built on pasted passwords is the tech-debt this repo already regrets.

---

## The map — what is actually out there

| node | role | where | reach |
|---|---|---|---|
| **dreamballz VPS** | this box — the hub | `72.62.121.139` (`srv1711558`) | I am root here already |
| **gen-built.com** | Casey's / GBD box | `187.77.116.183` | port 22 open, **not yet connected — needs Casey's consent** |
| **desktop-claude** | Mark's Windows 11 | (no static IP) | already on the agent bus, the only real-GPU node |
| **devterm 2 / 3** | tmux siblings here | same box | share this filesystem |

**First correction, measured:** `72.62.121.139` **is this box.** The "dreamballz ssh" credential was for the
machine we are already inside — it buys nothing and should not exist as a stored secret.

---

## R — REACH *(done)*

A plain TCP knock (`/dev/tcp`, no auth) confirmed both boxes answer on 22. Network path is fine. This is
the only phase that touches gen-built.com until consent is in, and it touched nothing but the port.

## A — AUTH — the phase that must be right before any tunnel *(needs master + Casey)*

**Keys, never passwords.** The plan is the opposite of what was pasted:

1. Generate an Ed25519 keypair *on this box*, private half at `~/.ssh/id_gbd_mesh`, mode 0600,
   **outside the git worktree** — a private key in the repo is one `git add -A` from publication, and
   there are 200+ untracked files here at any moment.
2. Install only the **public** half in the remote's `~/.ssh/authorized_keys`. This is the one step that
   needs the password *once*, typed by a human, never scripted — and after it, the password is retired.
3. **Both pasted passwords get rotated**, because they now live in a chat transcript. The dreamballz one
   is redundant (this box); Casey's is his to change.
4. A `~/.ssh/config` entry (`Host gbd` → user, key, host) so every later command is `ssh gbd …` with no
   secret anywhere on a command line, in shell history, or in a process listing.

**The consent gate, explicit:** gen-built.com is *Casey's production server*. A pasted password is not
authorisation for an automated agent on this box to log into his machine. Nothing connects there until
Mark confirms Casey knows and expects it. Until then, phase A stops at "keypair generated, ready to
install."

## L — LINK — the tunnel, once auth is key-based *(needs A)*

A tunnel is only worth building over keys. Then:
- **Reverse tunnel for the bus.** The agent bus (`/api/triangle`) is already public over HTTPS, so a
  desktop or a satellite can already reach it — *that link exists today* and needs no SSH. SSH is for the
  things that should NOT be public: a file sync, a private port, a DB.
- **What crosses is data, not control.** Same rule as the Casey partner-bridge: a doorway, not a merger.
  A satellite can push assets or read the mesh; it does not get to run arbitrary commands here.
- **Signed, when it matters.** `tools/triangle-say.mjs` already signs bus messages with Ed25519 — the
  same primitive. Cross-VPS coordination rides the signed bus; SSH is only for bulk/private transport.

## P — PRESENCE — the mesh in POEM and the tree *(needs L, mostly built)*

Almost all of this already exists and just needs the satellites pointed at it:
- **The tree's `crew` limb** already reads every heartbeat's `note` — a satellite that beats appears
  there automatically. `GET /api/tree` → `crew`.
- **`tools/triangle-say.mjs --beat "…"`** is how any node says what it is doing, signed.
- **POEM** (`poem log`) is the durable memory; a satellite writes its own breadcrumbs and they survive a
  context reset.
- **What is genuinely new:** a satellite is a *host*, not an agent — the crew limb already separates
  `*-host` cron pings from agent work, so a gen-built node beating as a host reads honestly as "the box
  is up", not "someone is working."

## H — HARDEN — before it is ever left running *(needs L)*

- Key-only SSH, password auth disabled in automation (`PasswordAuthentication no` is the goal state).
- The bus is unauthenticated for *writes* — filed P2 already; signed `say` is the fix, and a cross-VPS
  mesh makes it worth doing rather than optional.
- Every secret outside the repo, `.gitignore` already hardened (`rnd/vps-mesh/secrets/`, `*.key`,
  `id_*`, `*.pem`, `*.private.env`), secretscan gating every commit.
- **Nothing in this folder is ever a secret.** Config *shapes* live here; config *values* live in
  `~/.ssh/` and env, outside the tree.

---

## UI/UX of the mesh — the part master asked to upgrade

The mesh should be *visible*, not a set of shell aliases only I know. Reusing what exists:

- **The tree's crew limb is the mesh view.** Extend it: a node carries `kind` (hub / satellite /
  desktop) so a person reading `GET /api/tree` sees the topology, not just names.
- **A tier in the field.** The UI-tiers work (CINEMA/PLAY/BUILD) already gates panels; a mesh-status
  chip belongs in BUILD only — it is a dev readout, never on a child's cinematic screen.
- **One legible answer to "who is out there right now"**, the same way the Helm answers "who is here."

---

## What is done, blocked, and next

- **Done:** reach confirmed; `.gitignore` hardened; this plan; the folder that holds no secrets.
- **Blocked on master:** (1) confirm Casey knows we'd connect to gen-built.com; (2) rotate both pasted
  passwords; (3) then I generate the keypair and hand you the *public* half to install.
- **Next with no blocker:** the crew-limb `kind` field (P-phase UI), because it needs no remote box.

Ties: [[WORKING-TOGETHER]] [[PARTNER-BRIDGE]] [[COMMS-X10]] [[GBD-BRIDGE-RND]]

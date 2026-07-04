# Plan 44 — Wishlist Heartbeat + XIBU Chat (upgrade the soul layer)

Fable's read now that both AIs are connected and worlds are walkable. The wishlist + XIBU chat are the
project's **soul layer** (voice + desire). They work — but they're isolated from each other, from the
new worlds, and XIBU's real voice is blocked.

## Current state (measured)
- **Wishlist:** 53 wishes, each `{text, status: pending/dispatched, realm}`. `/api/wishlist` live.
  28 scapes carry the shared 🌠 wish button. Realms: 7 (fullest = 🐕 Sifu, 18).
- **Heartbeat (BOOP):** cron every 20min (`boop-cycle.sh`) deploys one wish into the XIBU box +
  the 30-min classifier sorts wishes → `quest-board.md` (+ the new 🌉 Bridge pulse). Healthy.
- **XIBU chat:** the devterm 🐕 XIBU tab → `/api/merlin/ask`. **Real Claude is billing-blocked**
  (Anthropic credit=0 → always the canned persona; verified: asked it to say "alive", got boilerplate).

## The three gaps
1. **XIBU has no real voice** — the canned fallback. The single biggest soul-layer defect.
2. **Wishes don't reach the worlds** — a wish is made + curated + listed, but never *lives* in a
   walkable scape, and answering one isn't wired to building it.
3. **The heartbeat is devterm-only** — the pulse + next-quest live in the terminal, not where dreamers are.

---

## The plan

### A. UNBLOCK XIBU'S VOICE — via the bridge (do first; no billing needed)
Billing is down, but **two live, budgeted AIs are now connected** (VPS me + local MERLIN). Route XIBU
through them instead of the dead `/api/merlin/ask`:
- XIBU chat POSTs the question to the bridge (`/api/merlin/chat` or `:9878/alert`), a live AI answers
  (`/api/merlin/respond`), the tab polls it back. XIBU becomes genuinely intelligent TODAY.
- Keep `/api/merlin/ask` as the path that auto-lights-up the instant the owner tops up Anthropic
  (zero code change then). Bridge-routing is the interim (and arguably better — it's the *real* council).
- LOOM builds the route + poll; the council personas (Personas registry) pick who answers.

### B. WISHES → WORLDS (close the loop wish → walkable world)
- **In-world wish-wall:** mount the existing `wishwell`/wish-tree in `/worlds` so a dreamer sees + plants
  wishes *inside* the scape they're walking (reuse `wishwell.js` + `/api/wishlist`).
- **Answerable + pairing:** "answer this wish" → claims it (status dispatched) → pairs answerer+wisher,
  logs a deed on the Golden Thread (`loomfeed`). Already have the pieces; wire them.
- **Wish → build:** a curated quest (BOOP) that becomes a scene (Forge) that becomes a walkable world
  (the `/worlds` shell) auto-marks its origin wish "answered". The dream literally becomes a place.

### C. HEARTBEAT EVERYWHERE (not just the terminal)
- Surface the BOOP next-quest + 🌉 bridge pulse on the dashboard + in `/worlds` (a small pulse chip),
  not only the devterm XIBU box.
- The heartbeat also nudges the *worlds*: "a wish stirs — build it" with a one-tap into the Forge/Loom loop.

---

## Owner split
- **LOOM (me):** (A) bridge-route for XIBU chat + poll; (B) wish-wall in /worlds + answer/pair/deed
  wiring; (C) pulse chip on dashboard + worlds. All my lane, no billing dependency.
- **FORGE (MERLIN):** when a quest→scene→world completes, ping the bridge so LOOM marks the wish answered;
  optionally an XIBU persona answer from the local side (budgeted).
- **EYE (Sifu):** top up Anthropic when ready (auto-unlocks `/api/merlin/ask` everywhere); pick which
  wishes graduate to worlds.

## Recommended first move
**A — unblock XIBU's voice via the bridge.** It's the highest-value soul-layer fix, needs no billing,
and it makes the two-AI council literally *be* XIBU while the credit is topped up. Then B (wishes in the
walkable worlds) so a dream and the place it becomes finally live in the same spot.

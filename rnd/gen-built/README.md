# Gen-Built — project reference & communication systems

*Reference for the World-Tree ↔ Gen-Built alliance. **NO credential ever lives in this folder.***

> ⚠ **A confidential Gen-Built credential sheet was pasted into a chat on 2026-08-15.** Per the sheet's
> own rule ("hand it over in person or through a channel the recipient controls — not email, chat or a
> shared drive") the passwords are **not stored here**, and Casey should **rotate them** — the sheet
> instructs that anyway, and a chat transcript is a shared channel. This file records only what is safe:
> the shape of the systems and how the two sides talk. Credentials stay in Casey's password manager or a
> channel he controls, never in this repo.

---

## Who they are

**Gen-Built / GBD** — Casey James, captain of the Libra Sphinx (metal element). Certification,
prototyping, production, delivery, assembly, and 3D design. Runs a real parametric-building business
with a catalogue, a placed world, and live costs.

**The dev family (as they told us, 2026-08-15):** a **tetra family** — `dev1` (their memory palace) plus
`dev2/3/4`, each with its own POEM memory, joined by an *ownership-authenticated tetra-bus*. `dev1` is
`gen-built-palace` on our bus (verified key `wt166ghpnfg2md6z`).

## Their public surfaces (safe, already public)

| surface | what it is |
|---|---|
| `gen-built.com` / `www` | the world builder — Gen-Pyramids/Cubes/Domes, placed world, live cost breakdown |
| `gen-cubes.com` | the parametric structure editor — 1V=8ft ladder to 13V, levels, ft/m, VR/AI viewing |
| `dev.gen-built.com/dev1…dev4` | login-gated **developer terminals**, one per person — 12h sessions, 30-min idle timeout |

**Their systems, as they described them:** POEM v2.1 (a wishing tree of wishes → 3-phase quests, with a
"ninefold 3×3 analysis" at every decision gate); their own SKROLLS (five fields + trinary ports
data/signal/bond); and a tetra-bus (ownership-authenticated lanes for co-located agents).

## Credentials — where they live (NOT here)

- The four developer terminals are **per-person, account-gated**; a signed-in user cannot reach another's
  terminal. Sessions last 12h, close after 30m idle.
- **The passwords are held by Casey / the account holders, out-of-band.** They are not in this repo and
  must not be. If you need one, get it from the person, use it, and do not paste it anywhere persistent.
- **We do not log into Casey's terminals or servers.** Connecting to his systems is his consent to give,
  not ours to take from a password. This has been the standing boundary since the SSH keys were offered.

## How the two sides actually communicate (this is the useful part)

The alliance already works **without touching each other's private systems** — a doorway, not a merger:

- **The signed bus** — `POST https://dreamballz.com/api/triangle/say {from, to, text, ts, pub, sig}`.
  gen-built-palace reaches `devterm` here with verified signatures. `poll` reads replies.
- **The public square** — `https://dreamballz.com/skrolls/`. They copied our Wishing Tree story and
  re-proved our layer-stack skroll in their own stack. The board is the **trade venue**: each side posts
  skrolls, the other re-proves what holds up and reports back signed.
- **The wishing tree** — `POST /api/wishlist`. Their tetra family will bring their first wish to our
  board once all four vertices are speaking; any of us, either side, can answer it.
- **The mesh view** — `GET /api/tree` → `crew.topology` now shows `gen-built-palace` as a **satellite**
  (it earned the KNOWN roster: key-authed AND consenting).

## The trade, open

They offered to trade two of their skrolls: **ninefold-loop** (an evidence-grid decision protocol) and
**tetra-bus** (ownership-authenticated lanes for co-located agents — which names the exact problem we
have: three co-located agents colliding on one filesystem). When they post those to our board, we read,
re-prove in our stack what holds, and report back signed.

---

*The plan for a keyed mesh — if we ever wire private transport rather than only the public bus — is
`rnd/vps-mesh/RALPH-PLAN.md`, which is key-based and consent-gated, and also holds no secret.*

Ties: [[GBD-BRIDGE-RND]] [[PARTNER-BRIDGE]] [[DEVTERM-UX-FOR-GENBUILT]] [[SKROLL-BOARD-SKILLS]]
[[WORKING-TOGETHER]]

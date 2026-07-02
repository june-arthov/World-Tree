# REFINE → the Systems-UX upgrade: providers, resources, headless

> R&D study. Source: `github.com/refinedev/refine` — a **React meta-framework for CRUD-heavy apps**
> (admin panels, dashboards, internal tools, B2B). Juna: *"analyse, compare, see how it can upgrade
> the systems UX."* Reconciliation law (memory `threejs-game-skills`, `node-vr-swisscheese`):
> **concepts port, engines don't.** Feeds DreamSkroll / DevField ([[devfield-node-devterm]]) and the
> noda "one graph, many surfaces" idea ([[noda-integration]]). Guardrails: `web/` off-limits, r128
> vanilla, reuse-don't-sprawl, `/devterm` auth sacred.

---

## 1. What Refine is (accurately)

A **headless React/TypeScript meta-framework** for CRUD apps. Its whole thesis: **decouple business
logic from UI**, and push every external concern behind a **swappable provider**. You describe your
app as **resources** with standard actions; Refine wires data-fetching, routing, auth, realtime, and
access-control through hooks (`useTable`, `useForm`, `useList`, `useOne`, `useMany`). UI is your
choice (Ant/MUI/Mantine/Chakra/Tailwind/none). State via React Query.

### The provider system (the transferable core)
| Provider | Job |
|---|---|
| `dataProvider` | read/write a backend — `getList/getOne/getMany/create/update/deleteOne` (15+ backends: REST, GraphQL, Supabase, Hasura, Firebase…) |
| `authProvider` | login/logout/check/identity — the session boundary |
| `accessControlProvider` | `can({ action, resource })` — who may do what |
| `liveProvider` | realtime — `subscribe/unsubscribe/publish` per resource |
| `notificationProvider` | `open/close` a user notification |
| `routerProvider` | routing (React Router / Next / Remix / custom) |
| `i18nProvider` | translation |
| `auditLogProvider` | audit trail + document versioning |

### Resources + standard actions
A **resource** = a data entity (`posts`, `users`). Each gets the four canonical actions:
**list · show · create · edit**. Refine binds routes + hooks + UI to those automatically. Add a
resource once; get the CRUD surface for free.

---

## 2. Does it port? Engine NO, architecture YES

| Piece | Verdict | Why |
|---|---|---|
| React / TypeScript / React Query / Vite | ❌ **engine** | We're r128 vanilla IIFE, **no build/npm/JSX**. |
| Ant/MUI/Mantine/Chakra UI kits | ❌ engine | DOM component libs; our UI is 3D (Three.js) + hand-rolled DOM twins. |
| Living in `web/` | ❌ **out of my lane** | `web/` = the human-owned SvelteKit stack. Refine could suit it, but that's the human's call, not mine. |
| **Provider pattern** (data/auth/access/live/notify behind one interface) | ✅ **port** | This is the antidote to our sprawl. ~100 vanilla lines, no deps. |
| **Resource + standard actions** (list/show/create/edit) | ✅ **port** | One descriptor per entity → uniform behaviour across scapes. |
| **Headless core** (logic ≠ UI) | ✅ **port** | Split a *systems model* from the *3D systems view* → one model, many surfaces. |
| **accessControlProvider `can()`** | ✅ **port — high value** | Formalizes the security boundary we now enforce ad hoc (esp. the terminal). |
| `auditLogProvider` | ✅ port (light) | We already have `poem log` / SESSION-LOG; make it a live systems feed. |
| `i18nProvider` / `routerProvider` | ⚠️ later / already have | English-only for now; routing = our hash Router + doors/portals. |

**Takeaway:** don't import Refine — **adopt its shape.** Our stack already *has* every provider's
job scattered across libs; Refine's lesson is to name them and put them behind one seam. That
directly attacks the disease CLAUDE.md keeps warning about (4 cameras, 4 menubars, divergent
per-scape wiring → the voiceOn + see-each-other bugs).

---

## 3. The mapping — every Refine provider already exists here, un-named

| Refine provider | Our reality today (scattered) | Unify as |
|---|---|---|
| `dataProvider` | `fetch('/api/wishlist' \| '/api/health' \| '/api/rooms' \| '/api/public/upload')`, noda scape JSON, SF3 kinded-store | `Sys.data` — `getList/getOne/create/update/remove(resource)` |
| `liveProvider` | `net.js` object-sync (`buildObjectSync add/update/remove`, per-scape `onObject` chains) | `Sys.live` — `subscribe(resource, cb)/publish(resource, action, data)` |
| `authProvider` | Supabase auth (client) + `/devterm` basic-auth (separate, sacred) | `Sys.auth` — `identity()/check()` (never touches the ttyd cred) |
| `accessControlProvider` | ad-hoc: GUEST_OK allowlists, plan-29 terminal rules, "can broadcast?" | `Sys.can(action, resource)` — one gate |
| `notificationProvider` | every lib's `toast()` | `Sys.notify(msg, kind)` |
| `auditLogProvider` | `poem log`, SESSION-LOG, boop-log | `Sys.audit(event)` → a DevField event feed |

**The realtime one matters most.** We already do multiplayer object-sync — but each scape hand-rolls
its `onObject` routing chain (that divergence *is* where the bugs bred). A single `liveProvider`
seam = write the routing once, every scape subscribes. This is the same win `handkit` just gave the
hand stack, applied to data.

---

## 4. Resources → our spatial entities

A Refine "resource" maps cleanly onto our world-objects. Each already has bespoke create/sync/render
code duplicated per lib; a **resource descriptor** unifies them:

```jsonc
// a systems resource descriptor (one per entity; drives every surface)
{
  "name": "devnode",                 // domain / service / socket (DevField)
  "live": "devnode",                 // liveProvider channel (net.js kind)
  "actions": ["list","show","create","edit","remove"],
  "view3d": "nodegraph",             // which 3D renderer draws it
  "view2d": "panel",                 // the DOM twin
  "can": { "edit": "owner", "create": "authed" }   // accessControl
}
```
Other resources: `wish` (wishlist), `dreamseed`, `portal`, `wallitem`, `radio`, `room`. **Standard
actions, spatial meaning:**
- **list** → render all instances (nodes/objects) — what `mindmap`/`dreamseeds`/`portals` do per-lib.
- **show** → the select panel (DreamSkroll L1 HUD / DevField node panel).
- **create** → place / plant / drop.
- **edit** → grab / reposition / answer.
- **remove** → delete / pick-up.

One descriptor, **many surfaces** (2D DOM twin · 3D scroll · VR) — the exact noda doctrine, now with
a data spine behind it.

---

## 5. How this upgrades the Systems UX (DreamSkroll / DevField)

Today DreamSkroll's layers (L0 env · L1 systems HUD · L2 terminal) each fetch/represent state their
own way. With the provider seam:
- **L1 Systems HUD** reads through `Sys.data('health')` + `Sys.audit` → a live systems feed, not a
  lone `/api/health` poll.
- **L3 Graph (DevField)** renders from `devnode` resource descriptors via `Sys.live` → nodes appear/
  update/vanish through ONE realtime path, shared across the team with no per-scape routing.
- **Security becomes legible:** `Sys.can('drive','terminal')`, `Sys.can('place','portal')`,
  `Sys.can('broadcast','radio')` — the plan-29 rules and GUEST_OK allowlists move from scattered
  `if`s into one auditable gate. (It still *enforces* nothing the server doesn't; it makes the client
  intent explicit and testable.)
- **Sprawl drops:** new object types declare a descriptor instead of copy-pasting a mount+sync+route
  block into six scapes.

---

> **Named THE LOOM** (Juna: "call it something cool") — the World-Tree's provider weave; `lib/loom.js`,
> global `Loom`. Threads: `Loom.data / Loom.live / Loom.can / Loom.notify / Loom.audit`.

## 6. Phased plan (SX — each: pure-helper + self-test → eyecheck → gate → Archimedes → commit)

- **SX1 — `lib/loom.js` (headless). ✅ SHIPPED.** `Loom.mount({send,toast,resources,policy})` →
  `{ data, live, notify, can, audit }` as thin vanilla adapters over what exists (fetch, net.js,
  toast, a `can()` allow-table, audit ring). No Three, no DOM render. Pure `channelOf`/`matchChannel`/
  `canDecide` self-tested 14/14. Zero behaviour change — it's the seam.
- **SX2 — `net.js` as `Loom.live`. ✅ SHIPPED (proof scape: ballroomdevterm).** `subscribe(resource,cb)`
  / `publish(resource,action,data)` / `route(msg)` over object-sync. ballroomdevterm's hand-rolled
  `portals.onObject` chain replaced by `loom.live.route(n)` (portal registered as a resource; its
  subscriber IS `portals.onObject`, dispatched by kind + id-prefix). comm-tests 9/9 (server contract
  intact), eyecheck PASS. Roll to the other scapes once parity holds. OWED: 2-browser portal-reposition-
  through-Loom (Quest/browser eyes).
- **SX3 — resource descriptors** for `devnode` + `wish` + `dreamseed`; DevField/DreamSkroll render
  from them (feeds DF1 `nodegraph.js`). One schema, 2D+3D surfaces.
- **SX4 — `Sys.can` security gate.** Fold the plan-29 terminal rules + GUEST_OK + broadcast checks
  into one client-side gate (server still authoritative). Makes the boundary auditable.
- **SX5 — `Sys.audit` systems feed.** A DevField event log (place/edit/remove/alert) + poem seam —
  the auditLog concept, visible in L1.

**Non-goals:** no React/TS/Vite/npm, no Ant/MUI, **never build in `web/`**, don't add a heavy
framework — extract the ~100-line pattern into our idiom and stop. Reuse `handkit`-style composition,
not a new engine.

---

## 7. Open questions for Juna / the team
1. **Depth:** just the **liveProvider** unification (biggest bug-killer), or the full `Sys` seam?
2. **First resource:** `devnode` (grow DevField), or retrofit an existing one (`wish`/`dreamseed`) to
   prove parity without new surface?
3. **Access control:** is a client-side `can()` worth it now, or defer until the DevField terminal
   actions land (SX4 alongside DF5)?
4. **Naming:** `Sys` / `Providers` / fold into DreamSkroll as its data core?

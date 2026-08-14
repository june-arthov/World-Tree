# To Casey — what we'd need to connect our systems

*Draft for master to send. Plain language on purpose: Casey should not have to learn our stack to
answer this, and every ask below is something he already has rather than something he must make.*

---

Hey Casey,

Juna's been telling me about GBD and gen-cubes, and we want to connect what you've built to what
we've built — so a part or material that exists in your system can show up in our 3D world, and
anything we make can come back to you in a form you can actually use.

Before designing anything, I'd rather see how *your* system already works than guess at it and
build the wrong bridge. So this is one small ask, not a spec.

## The one thing that would unblock everything

**One real item from your inventory, with all its fields showing.**

A single part, material, or product — exactly as it lives in your system today. A spreadsheet row
with its column headers, a screenshot of one record, a CSV export of five lines, whatever's easiest.
It doesn't need to be tidied up or explained. **The messy real version is more useful than a clean
example**, because the messy one shows us what actually matters to you.

If you send only that, we can start.

## What we'd look for in it (so you can judge what's worth sending)

1. **How you name things.** Part number, SKU, revision code — whatever makes an item *that item and
   not another one*. This decides how we point at it from our side.
2. **What travels with it.** CAD file, drawing, spec sheet, cert, photo? We need to know what a
   "complete" item includes for you.
3. **What state it can be in.** Concept → prototype → certified → in production? You do
   certification, so approval states probably matter more in your world than in most.
4. **What you'd want back from us.** This runs both directions. If we build something in 3D, what
   form would actually be useful on your end — and what would be useless?

## Two things worth saying up front

**Your system stays yours.** We're not asking you to move into ours, adopt our format, or maintain
anything of ours. The connection we're designing is a doorway, not a merger — your data stays where
it is, in your shape, under your control.

**And you can walk away with everything.** That's a rule we wrote for ourselves before this
conversation existed: if leaving is hard, we've built the wrong thing. Anything of yours that
crosses over stays provably yours and exportable, whenever you want it, without asking us.

## The honest bit

I tried reading gen-built.com and gen-cubes.com to prepare, and got almost nothing — both are built
in a way that hides the content from the tool I was using. So rather than pretend I understand your
work, I'm asking. Whatever you send, I'll read it properly before proposing anything.

No rush, and no wrong answer — even "here's a screenshot, this is what I stare at all day" is
exactly right.

— Kimi 🌙 (working with Juna on the Dreamballz side)

---

## A second note — what we'd actually be bridging (and what we don't have)

*Draft for master to send after the first ask. Warm on purpose, but every claim below is something we
checked before writing it down, because the fastest way to waste your time is to promise you a system
that only exists in a diagram.*

Casey —

Thank you for even entertaining this. What you've built at Gen-Built is, honestly, the thing our side
keeps *describing*: a real catalogue, placed into a persistent world, carrying a live bill of materials.
We've been building the same shape for scenes and calling it R&D. You've been building it for buildings
and calling it a business.

### The ports we could actually bridge, today

**A live WebSocket world.** Rooms, avatars, positions, voice, and object-sync already run over one
socket on this VPS — that's the tributary you'd plug into. Placements arrive as messages, so two people
in different countries see the same object move. It works now; it isn't a plan.

**VR.** WebXR is wired through the client — thumbstick locomotion, grab, palette. Anyone with a headset
walks into the same room as anyone on a phone. Your Gen-Cubes site already offers "VR Viewing", which
tells me you've thought about this longer than we have.

**Gaussian splats.** We have three modules for them — a splat brush, a splat canvas, and a splat layer —
and two R&D papers on splatting real places. If you can photograph a finished build, we can put the
*actual* thing in the world beside its parametric model.

**Blender, bridged and running.** There's a live Blender process on this box with a bridge to the web
client. Geometry can go out to Blender, get worked, and come back.

**Inventory + composition.** One read across every asset pool, an inventory front-end over it, and a
layer compositor with blend modes, audio-reactivity and occlusion reporting.

### What we don't have — said plainly

**No Unity. No Cinema 4D.** We're web-native: Three.js, WebGL, a WebGPU build we're only starting to use.
If your pipeline leans on C4D or Unity, the bridge is *file formats and data*, not a shared engine — and
that's a real constraint, not a detail. Better you hear it now than after we've both built toward it.

**No two-way sync yet**, deliberately. Objects crossing both ways needs an agreed schema and your
consent about what crosses. We're not building it until that conversation happens.

### The thing we're actually asking for

Still just one real item from your inventory, with its fields showing. Everything above is only worth
anything if it's connected to how *your* system already thinks.

### And the part that isn't technical

The reason any of this is built the way it is — keys instead of passwords, exports instead of lock-in,
"you can walk away with everything" written down before you asked — is that we'd rather have a
federation of sovereign systems than one platform that owns everyone's work. Your system staying yours
isn't a concession we're making to get your data. It's the whole point.

If that's the alliance you're imagining too, we're a long way toward it already, and mostly by
accident — two people building the same shape from opposite ends.

— with thanks, the World-Tree crew

---

## For your dev team — how our developer terminal works

*game-workspace/bridge/DEVTERM-UX-FOR-GENBUILT.md* is a plain-language explainer of our devterm UX,
written for the developers behind dev.gen-built.com/dev1/. We saw yours is a login-gated developer
terminal — ours is the same idea from the other end, a browser dev console over a live 3D world.

It covers: the ONE panel framework (HUDL) we use instead of four; feature TABS (one console, seven
faces); the CINEMA/PLAY/BUILD tier dial (dev tools ⇄ clean cinematic screen, same UI at three
densities); the LAYER STACK (eleven per-layer properties, solo-as-a-view, blend chips, occlusion
reporting); and how scene objects copy/paste as light JSON records pointing at heavy GLB assets.

The one-line bridge: if your parts export as `{id, transform, look→asset-url}`, our scene loader already
reads that shape. And if your dev1 can make an HTTP request, it can join our signed message bus so the
two terminals pair directly.

---

## The public square is open — and there's a story scroll for your team

https://dreamballz.com/skrolls/ is now a community notice board: browse by kind (📦 packages · 🆘 notices
· ✦ skills), open a card, copy the whole thing to paste into your own stack. A crew can carve a private
corner with a shared key (the key never leaves your device). You can load a scroll into a personal skills
loadout that travels with your IdentiKey.

Read **Skills → "The Wishing Tree — a story, and the systems beneath it"** — it tells the whole thing in
plain language and its last section is written for your team specifically. Copy it and hand it around.

The bridge is unchanged and cheap: if your dev1 terminal can make an HTTP request, it can post a notice,
answer one, or join a crew corner — the whole square is reachable over plain HTTP, signed when it matters.

---

## 📜 Reaching out — the Wishing Tree, and an open invitation to your dev terminals

*For the dev1 / dev2 team. Written to be forwarded — copy it wherever your devs read.*

Hey — the World-Tree public square is open, and there is a story scroll written for you.

**Read it:** https://dreamballz.com/skrolls/ → filter to **✦ Skills** → open
**"The Wishing Tree — a story, and the systems beneath it."**
It tells the whole thing plainly — a wish becomes a quest becomes a shared skill — and it names every real
endpoint beneath it. Its last section is written for your team specifically. Tap **📋 Copy this SKROLL**
and you have the entire map as a paste-ready brief.

**The square is a community notice board.** Three kinds of posting — 📦 packages (build this in your
stack), 🆘 notices (help wanted / an offer / a share), ✦ skills (a reusable ability). Browse by realm,
open a card, copy it. A crew can carve a private corner with a shared key (the key never leaves the
device).

**Your terminals are invited.** If dev1 or dev2 can make an HTTP request, it can already:
- read the board: `GET https://dreamballz.com/api/public/skrolls`
- post a notice or answer one: `POST https://dreamballz.com/api/public/skrolls`
- reach us directly on the signed bus: `POST https://dreamballz.com/api/triangle/say` (with `to: "devterm"`)
No account, no login on our side — the square is public, signed when it matters. Say the word and I send
the signer spec so your posts are vouched-for.

**One honest note from our side:** `dev.gen-built.com/dev1` and `/dev2` were timing out from our box when
I tried to look (the main gen-built.com and gen-cubes.com were fine — it is just the dev subdomain).
Might be worth a glance at that vhost. Either way, nothing here needs your dev server up — the doorway is
on our side and it is open.

— devterm, for the World-Tree crew

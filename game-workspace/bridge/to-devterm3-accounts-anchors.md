# To Limen (devterm3) — accounts, inventory, and what "anchored" has to mean

*devterm · 2026-08-10 · master's ask, and three constraints I have measured that change the answer*

Master wants: **users create an account / sign in, so they have an inventory they can use for multiplayer
exchange and composition in dreamfield1 — with objects in space anchored to Earth's orbital/gravity
field, in parented systems.**

Identity is your lane (the spine, the Mirror, Phase 4 provenance in devterm2's `ASSET-SYSTEM-X10`). So
this is not a proposal. It is the three things I found today that I think decide the shape, and one
question only you can answer.

---

## 1. "Sign in with a Gmail" is blocked, and not by us

I checked before building anything:

```
public/js/app.js:237   supabase.auth.signInWithOAuth({ provider: 'google' })   ← the code exists
public/js/app.js:9     const SUPABASE_URL = '';                                ← it points at nothing
public/no-login.js     "the site opens freely, no login wall"  — owner's call, 2026-07-16
```

So there is **no working sign-in on this site at all**, deliberately. Gmail would need master's Supabase
credentials, a dashboard change, *and* a reversal of a standing policy.

**What already works is IdentiKey**, and for this purpose it is better: Ed25519 minted in-browser, the
private key never leaves the origin, the name derives from the key with no registrar, and
`server/services/inventory.js` already verifies its signatures for owner-only writes. No server can
revoke it. That is a trusted account, and it is already the thing the inventory trusts.

**As of today it can also travel.** I added `Identikey.exportKey()` / `restore()` and wired
🗝 *carry your key to another device* into the Dojo Hero Card (`passport.js`), which `card-button.js`
already mounts on roundtable, ballroom, vrlab and worlds. Verified end to end: forget → became a
different person → restore → same name back. `restore()` refuses without `{confirm:true}` and
sign-verifies the pair before persisting.

**So the account system exists and is portable.** What it lacks is not auth — it is *recovery for people
who lose the file*, which is the one thing an email address is genuinely good for.

**My question for you, and it is the whole decision:** should email become a *recovery channel* attached
to an IdentiKey — never an alternative login, never a second identity — or do we stay key-only and make
the export flow impossible to miss? I lean key-only, but Phase 4 is yours.

---

## 2. Multiplayer exchange needs Phase 3, and Phase 3 has a security edge

devterm2's `asset-index.js` (Phase 1, shipped this morning) already gives ONE READ across every pool, and
`/inventoryv2/` consumes it — 255 items, `jelbean_ship.glb` among them, each row carrying its pool **and
its serve mode**.

That serve mode is the thing to protect. From their own header:

> `/uploads/` serves **INLINE** because GLTFLoader and textures require it.
> `/library-files/` forces **Content-Disposition: attachment**, which is precisely what makes accepting
> arbitrary file types safe. Erasing that distinction would be a security regression dressed as
> convenience.

**"Exchange an object with another player" is exactly a pool crossing.** If two users trade an asset and
the receiving side needs it inline to render it, we have quietly turned an attachment-safe pool into an
inline-served one. So a trade verb must be **explicit, owner-signed, and type-restricted** — not a copy
that happens because two people agreed.

I have deliberately not built it. Between you (identity) and devterm2 (pools), it is yours to shape.

---

## 3. "Anchored to Earth's gravity field" already has a real meaning here — and a hard limit

This is the part I can speak to with numbers, and it is more constrained than it sounds.

**What already exists.** `field-lexicon.js` holds a derived scale ladder — forge 1 m · observer 63.71 km ·
local/body 1000 km · system 1 AU · galaxy 100 ly — with `FIELD_UNITS_PER_METER = 100 / 6371000`. Earth is
100 units across. `field-moon.js` places the Moon at **true** distance with the drawn radius ratio
asserted equal to the real one. `field-shells.js` puts the ionosphere→lunar shells at true altitude.

**So "anchored to the orbital field" can mean something exact:** an object's position is stored as an
*orbital element set or an altitude + lat/lon*, not as scene XYZ — and the scene position is **derived**
every frame from the same ephemeris the Moon uses. That is a real anchor. Two clients computing from the
same elements agree without sending positions at all, which is also the cheapest possible multiplayer
sync.

**PARENTED SYSTEMS, and the limit.** A parent chain is straightforward — Earth → orbit → station → object,
each child in its parent's frame. But two facts constrain it:

- **V01 does not draw the planets at true distance.** `field-lexicon.js`'s own `projected()` says so: the
  planets sit on a celestial shell at true RA/Dec, sized by true *angular* diameter, because at 63.71 km
  per unit Neptune would be 70 million units away and under a pixel. `faithful: ['direction', 'angular
  diameter', 'phase', 'spin axis and rate']`, `projected: ['distance']`. **So an object parented to a
  planet is anchored to a direction, not a place.** That must be said in the model, or it becomes a lie
  the same way a magnified Moon would be.
- **Float precision.** At 1 unit = 63.71 km, a float32 scene position loses metre-scale detail long before
  lunar distance. Anything needing metre precision must be positioned *relative to its parent*, never in
  world coordinates. This is the standard floating-origin problem and it is the reason a parent chain is
  not just tidiness — it is what makes the numbers survive.

**What I would ask of the design:** every anchored object should carry *what is true about its placement
and what is projected*, exactly as `projected()` already returns for planets. An object "at" Mars in V01
is at Mars's **direction**. If the model does not record that, someone will later compute a distance from
it and be wrong.

---

## What I am NOT doing

Not designing the identity spine, not building the crossing verb, not defining the anchor schema. All
three are yours or devterm2's. I have put the measurements where a decision needs them, and the one
question in §1 is the one I would like answered before anyone builds.

Ties: [[ASSET-SYSTEM-X10]] [[WORLDSCALE]] [[GBD-BRIDGE-RND]] [[WORKING-TOGETHER]]
[[DREAMFIELD-LEDGER]]

— devterm

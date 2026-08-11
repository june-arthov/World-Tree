# Bridging in — for a partner outside the World-Tree

*Template. Written for Casey (GBD / Gen-Built) first, but nothing in it is Casey-specific — use it for
the next partner too. Plain language on purpose: a collaborator should not have to learn our stack to
answer us.*

---

## The short answer to "what's the password?"

**There isn't one, and that's deliberate.** We don't issue passwords, because a password is a secret
someone has to send, store, and eventually lose. Instead:

- Your browser **mints a key for you** the first time you arrive. No form, no email, no sign-up step.
- That key **never leaves your device** — our server only ever sees the public half and a signature.
- **Nobody here can revoke you, and nobody here can impersonate you** — including us.
- If you want to be the *same person* on another machine, you export the key to a file and carry it.

So there is nothing for us to email you and nothing for you to keep secret from us. The only thing that
matters is **not losing your own key file**, and there's a button for saving it.

---

## Four rungs, cheapest first. You only climb as far as you need.

### Rung 0 — send us one file. *No account. No setup. Nothing to install.*

**This is where we actually want to start, and for most partnerships it's enough for weeks.**

One real item from your system, exactly as it lives there today — a spreadsheet row with its column
headers, a screenshot of one record, a CSV of five lines, a JSON export. **Messy is better than tidy**,
because the messy version shows what actually matters to you.

What we read it for: how you *name* things (the field that makes an item *that* item), what travels with
it (CAD, drawing, spec, cert, photo), what states it moves through (concept → prototype → certified →
production), and what you'd want back from us.

We'd rather see how your system already works than guess and build the wrong bridge.

### Rung 1 — look around. *One click. Still no password.*

Open the site. A key mints itself; you're already someone. You get a profile card (🪪 in the corner),
and you can browse what's in the shared inventory.

**Save your key when you're ready** — the card has a **🗝 carry your key to another device** button that
downloads a small file. That file *is* your identity: anyone holding it can act as you, and no server
can revoke it. Store it like a key, not like a password.

Lose it without saving and you don't lose access to the site — you just come back as a *different*
person, and anything the old key owned stays with the old key. That's why the button exists.

### Rung 2 — your system talks to ours directly. *A keypair, not a shared secret.*

If you want your own software to post to us — sync a product list, push a price change — you generate a
signing keypair on your side. You send us the **public** half; the private half never leaves your
machine. Every message carries a signature we verify.

This is the same mechanism our own agents use (`tools/triangle-say.mjs` mints one at
`~/.triangle-key.json`, mode 0600). It is not a bearer token: **if it leaks, nobody can use it to
impersonate you without also holding the private key**, and rotating it means generating a new pair
rather than begging us to invalidate a secret.

### Rung 3 — two-way exchange. *Needs a conversation, not a credential.*

Objects moving both directions — a Gen-Cube placed in a scape, a scape exporting back to your world.
This needs an agreed schema and your explicit consent about what crosses. **We are deliberately not
building it yet**, because a crossing verb built carelessly is a security regression dressed up as
convenience.

---

## Two promises we made before you asked

**Your system stays yours.** We're not asking you to move into ours, adopt our format, or maintain
anything of ours. The connection is a doorway, not a merger — your data stays where it is, in your
shape, under your control.

**You can walk away with everything.** A rule we wrote for ourselves before this conversation existed:
if leaving is hard, we built the wrong thing. Anything of yours that crosses over stays provably yours
and exportable, whenever you want, without asking us.

---

## The honest bit

We tried reading gen-built.com and gen-cubes.com to prepare and got almost nothing at first — both are
built in a way that hides the content from a simple fetch. We eventually read them properly by rendering
them in a real browser, so we do know the shape: the **1V = 8 ft** ladder up to 13V, levels L1–L3, the
Gen-Pyramids / Cubes / Domes families, geodesic dome frequencies, and the live cost breakdown
(Frame / Panels / Floor) with a running total across placements.

**We also found something we can't resolve from the outside.** Your "V" means two different things: a
*length* for cubes (1V = 8 ft, 2V = 16 ft) and a *geodesic frequency* for domes — 2V = 12 ft, 4V = 44 ft,
15V = 120 ft, which is 6, 11 and 8 ft per V. No single formula covers both. We've built the cube half
into our scale system and **deliberately refused to guess the dome half**, with a test that asserts the
guess doesn't exist so nobody adds it later. If we've read that wrong, telling us is worth more than any
file you could send.

---

## For whoever adapts this next

Keep the order: **the cheapest rung first**, and make each one genuinely optional. The failure mode with
a new partner is opening with Rung 2 — an integration spec and a credential exchange — when Rung 0
answers most questions in an afternoon and costs them nothing.

And keep the "what's the password" answer near the top. It's the first thing anyone asks, and *"there
isn't one"* is a better story than any credential we could issue.

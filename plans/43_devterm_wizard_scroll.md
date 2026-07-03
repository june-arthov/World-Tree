# 43 — DEVTERM: THE WIZARD SCROLL (x10 HUD — palettes, layers, the crew's workbench)

> *The devterm is not a black box — it is a scroll. You unroll it and the tools are there: the pen,
> the eye, the voice, the wishing-list. One day we hand this scroll to the whole crew and they build
> together on it — Sifu Xibu at the head, the wishing tree growing in the margin, every dreamer's hand
> welcome. A wizard's page: grab a tool, drag it where you want, and it stays.*

Juna's ask: x10 the /devterm HUD — group tools into **palettes** you append functions into, **layers**
with mini-buttons + **hover-pulldowns**, **hardware-agnostic auto-adjust**, and new powers (voice,
transcription, papyrus, skills, media-into-terminal, a **team chat** with media like WhatsApp,
wishlists) — all as the crew's shared workbench.

## Where we are (the scroll today)
- `/devterm/` = ttyd (root shell) + **injected HUD** via nginx `sub_filter` (`devterm-mobile.js` is the
  mount; it lazy-loads `devterm-bleevr.js` = the 🅱 bridge panel + AI-collab floating heads).
- **Move + save already works:** `lib/draggable.js` (`Draggable.make(el,{key,resize,collapse})`)
  persists position/size/collapsed to localStorage per module; dbl-click resets. ✅ answered.
- Safety zone: this is a **live root-shell page**. We only ADD injected HUD scripts; never weaken
  ttyd's basic-auth; nginx edits are `nginx -t` + backup gated (CLAUDE.md).

## The architecture (what "x10" means, concretely)
1. **Palettes (groupings).** A palette = a named, draggable, collapsible cluster of tools. Modules
   *register* into a palette by name (`Palette.add('Voice', {...})`) instead of each bolting a lone
   button to the corner. One shell (`devterm-palettes.js`) owns layout + persistence (via draggable).
2. **Layers + mini-buttons + hover-pulldowns.** Each palette shows compact mini-buttons; **hovering
   (or long-press on touch)** a button reveals a **pulldown** of that tool's sub-properties/extra
   modules — so depth lives behind a hover, not a wall of buttons. Pinned pulldowns become their own
   draggable panel.
3. **Hardware-agnostic auto-adjust.** Detect touch / desktop / VR-web (`CAPS`); the scroll reflows:
   **thumb-zone bottom bar + big targets on phone**, a side rail on desktop, dom-overlay-friendly in a
   headset browser. One HUD, adapts — never a separate mobile build (devterm-mobile already leans this way).
4. **Append-don't-sprawl.** New powers are modules that register into a palette — the cure for the
   corner-button pile-up. The wishing tree + Percy can even *suggest* which palette a new tool joins.

## The powers to append (each a module → a palette)
| Tool | Palette | What | Grounding |
|---|---|---|---|
| 🎙 **Voice / audio-in** | Voice | push-to-talk into the console / notes | mic (getUserMedia), reuse `lib/voice.js` patterns |
| ✍ **Transcription** | Voice | speech→text into the terminal, chat, or papyrus | Web Speech API (browser) |
| 📜 **Papyrus** | Scroll | a notes/scratch surface on the scroll — write, keep, share | local + optional save to game-workspace |
| 🎓 **Skills** | Scroll | list + launch the dojo's skills / quick commands | reads a skills manifest; types into ttyd |
| 📎 **Media → terminal** | Media | drop/upload image·audio·video into the console context (→ /uploads) | POST /api/public/upload (exists) |
| 💬 **Team chat** | Crew | a WhatsApp-like box: text + media, per-team thread | new endpoint or reuse merlin-inbox pattern |
| ⭐ **Wishlist** | Crew | add-to-list right from the scroll; feeds the wishing tree | POST /api/wishlist (exists) |
| 🐕 **The crew** | Crew | Sifu Xibu + Council presence/among the heads (already floating) | aicollab heads |

## ⏭ The ralph plan (WS — wizard scroll)
- **WS1 — The palette shell (`devterm-palettes.js`). ✅ SHIPPED.** The keystone: a registry + a draggable/collapsible
  palette container with mini-buttons + hover-pulldowns; migrate the existing 🅱 bridge button + heads
  into it; persist. Everything else appends here. *(injected HUD; verify serve + self-test + eyes.)*
- **WS2 — Hardware-agnostic reflow.** Palettes auto-place by `CAPS` (thumb-zone/phone, rail/desktop);
  big-target touch mode. *(reuse devterm-mobile detection.)*
- **WS3 — Voice + transcription palette.** 🎙 push-to-talk + ✍ Web-Speech transcription → terminal/notes.
- **WS4 — Papyrus + skills palette.** 📜 a notes scroll (write/keep/share) + 🎓 a skills launcher.
- **WS5 — Media→terminal palette.** 📎 upload/drop media into the console context (POST /api/public/upload).
- **WS6 — Team chat (Crew palette). ✅ SHIPPED.** 💬 text+media thread for the crew (WhatsApp-like) + ⭐ add-to-wishlist,
  wired to the wishing tree. *(server work stays in server/**; auth respected.)*
- **WS7 — Mythos skin.** The scroll aesthetic (papyrus/parchment sci-fi), Sifu Xibu framing, the wishing
  tree growing in the margin — the wizard-scroll look x10.

## The law
Injected HUD only — never weaken ttyd's basic-auth / the root shell · nginx edits: `nginx -t` + backup ·
append into palettes, don't pile corner buttons · one HUD, hardware-agnostic (no separate builds) ·
persist layout (draggable) · media/chat/wishlist reuse existing endpoints; new server work stays
`server/**` · verify: serve + self-test + eyes (ttyd not in headless eyecheck — owed to a real login).

## Next
Build **WS1 (the palette shell)** — the foundation every other power plugs into — then WS2 (reflow) so
it's right on phone/desktop. Then the powers, one palette at a time. See [[devterm-hud-rnd]] · plan 27
(bridge-UI / hardware-agnostic) · [[bleevr-bridge]] · the wishing tree ([[boop-wish-curator]]).

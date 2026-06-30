# 29 — TL2 SECURITY DESIGN — a live terminal in VR without weakening the root shell

> **Status: ✅ GO — APPROVED & BUILT (`d94f6b3`).** Juna said "tl2 first". Built **Approach A only**
> (mirror the same-origin authed iframe + forward keys, local-only, kill-switch flag, zero auth
> change) in `lib/xterm3d.js`, wired into roundtable. Refinement vs the doc: we mirror the iframe's
> `window.term` text BUFFER rather than `drawImage` its canvas — ttyd defaults to the webgl renderer
> whose backbuffer can read back blank, so the buffer path is the robust same-origin read (identical
> security posture: no cred, no ws, no broadcast, no auth relaxation). Gates 2/3/4/5 verified
> headless; gate 1 (window.term reachable when authed) + zero-Uncaught + the visual/typing check are
> Juna's eyes on the Quest.
> This is the security review that gated plan 28's TL2 (a real typing terminal inside the headset).

## What TL2 wants
In immersive VR, CSS3D can't render (plan 28), so the live /devterm can't be the real iframe in 3D.
TL2 = a **real, typing terminal as a 3D surface in the headset** (L-WORLD / L-COMP).

## The asset we're touching (handle with care)
- `/devterm/` = **ttyd**, a **writable root shell** (`-W`) running `tmux … devclaude.sh`, bound to
  `127.0.0.1:7681`, base-path `/devterm`, behind its **own HTTP basic-auth** (`ttyd -c dev:••••` — the
  credential is NOT reproduced in this repo) and nginx. This is the most sensitive endpoint on the box.
- **Standing rule (memory + CLAUDE.md):** keep its basic-auth; **never weaken, proxy, or expose creds.**

## Threat model — what we must NOT do (any of these = NO-GO)
1. ❌ Put the ttyd credential in client JS / a query param / a committed file.
2. ❌ Proxy the ttyd websocket through the node app (that bypasses the basic-auth boundary).
3. ❌ Relax nginx/ttyd auth so the scape can connect without the user authenticating.
4. ❌ Broadcast terminal output to peers over our WS (each user must drive their OWN authed shell;
   shell pixels/keystrokes never travel the multiplayer channel).
5. ❌ Widen the shell's reach (it stays `127.0.0.1` + nginx + basic-auth; TL2 adds no new network path).

## The three approaches, weighed
| # | Approach | Auth impact | Verdict |
|---|---|---|---|
| A | **Mirror the same-origin authed iframe's canvas** into a 3D CanvasTexture + forward input to it | **NONE** — the iframe authenticates exactly as today; we only read our own same-origin DOM | ✅ **RECOMMENDED** |
| B | Run a fresh `xterm.js` + attach-addon, open ttyd's ws directly from the scape | needs JS to carry/handle the basic-auth on the ws handshake → credential handling | ❌ rejected (touches creds) |
| C | Proxy ttyd ws via node, terminate auth there | bypasses the basic-auth boundary | ❌ rejected (rule 2) |

## ✅ Recommended design — Approach A (zero auth change)
`/devterm` and the scape are the **same origin** (`https://xibudojo.com/…`), so the parent page may
read the iframe's DOM. The plan:
1. Load the **real /devterm iframe** (hidden/offscreen). The browser shows ttyd's **basic-auth prompt
   exactly as today** — the user authenticates; the iframe holds the authed session. **We never see or
   handle the credential.**
2. ttyd renders the terminal to an **xterm.js canvas inside that iframe**. Because it's same-origin, we
   `drawImage(iframeCanvas → ourCanvas)` each tick (throttled ~10 fps) → a `CanvasTexture` on the table
   screen (and later an `XRQuadLayer` for crispness). **The pixels are our own canvas → textures fine in
   VR; nothing cross-origin, nothing tainted.**
3. **Input:** vrkeys (the on-screen/OpenXR keyboard) dispatches key events into the iframe's focused
   xterm — the iframe's *own* ws (the authed one) carries them to the shell. We forward keys; we do not
   open a shell connection ourselves.
4. **Multiplayer:** the terminal is **per-user and local** — only the console *anchor's position* syncs
   (already shipped). Shell output/keys **never** touch the multiplayer WS.

**Net auth delta: ZERO.** The basic-auth boundary (browser ↔ nginx ↔ ttyd) is byte-for-byte unchanged;
TL2 only mirrors an already-authenticated, same-origin surface into 3D and forwards keystrokes to it.

## Residual risks + mitigations
- **ttyd renderer must expose a readable canvas.** ttyd uses xterm's canvas/webgl renderer → there is a
  canvas. *Verify first;* if it's the DOM renderer (no canvas), TL2 falls back to the current dom-overlay
  in VR (safe degrade, no shell exposure).
- **Shoulder-surfing in a shared room:** a bystander avatar could "see" your terminal texture in-world.
  Mitigation: the terminal texture renders **only on the local client** (not broadcast); peers see the
  blank console anchor, never your output. (Same posture as the share-screen placeholder.)
- **Session lifetime:** mirror only while the panel is open; stop the draw loop + drop the texture on
  close/blur (dispose) so output isn't left painted in the world.
- **Accidental input:** vrkeys forwards only when the terminal panel is focused/open.

## Verification gates (before it's called done)
1. Confirm ttyd's iframe exposes a same-origin readable canvas (no taint on drawImage).
2. The basic-auth prompt still appears + is the only auth path (no creds in JS/network/files — grep the diff).
3. Keystrokes reach the shell only via the iframe's own ws; nothing shell-related on the multiplayer WS (2-socket capture).
4. Output texture renders local-only; a 2nd client sees a blank anchor.
5. safe-restart + zero `Uncaught`; flatscreen path (TL1) unaffected.

## The decision (for Juna)
**GO** → I build Approach A only (mirror same-origin iframe canvas + vrkeys input, local-only, zero auth
change), behind a flag, verify the 5 gates, and you eyes-check on the Quest.
**NO-GO / not yet** → TL2 stays unbuilt; VR keeps the dom-overlay /devterm (already works), TL1 (live
iframe in 3D on flatscreen) stands.

I will not build TL2 until you say GO. If GO, confirm: Approach A, flag-gated, local-only — yes?

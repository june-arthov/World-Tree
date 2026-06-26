# 10 — TERMINAL — ALWAYS ON

## The dream
**Virtual desktop terminal:** sculptable, always available; cross-OS / cross-device (desktop, laptop,
mobile, iPad, VR headset); self-agnostic rendering; web-browser entry (open URL in a VR headset → press
a button → *inside the internet*). Command paths: `/portals /keys /scapes /composers /inventories
/persona /ui /experience`.

## ═══ GROUNDED (what's real on the box — this is literally how you reach Sifu) ═══
- **Always-on terminal — built.** **ttyd** web terminal (`127.0.0.1:7681`, base-path `/devterm`,
  systemd `ttyd.service`), proxied at `https://xibudojo.com/devterm/` + embedded as the dashboard "SSH
  Console" tab. Cross-device by virtue of being a web page (phone/iPad/desktop/headset browser).
- **Survives phone drops — built.** Claude runs inside **tmux session `main`** via `devclaude.sh`
  (`claude --continue` auto-resume loop). A drop just detaches; reload `/devterm/` to reattach; a
  crash/reboot relaunches with `--continue`. (memory `ttyd-tmux-persistence`)
- **Mobile pod — built.** `public/devterm-mobile.js`: cartoony 8-bit pod — 🎈 md loader, 📤 all-media
  upload + green ▶ SEND-to-terminal, 🩺 Percy diagnostic, 🌀 BOOP. (memory `devterm-hud-rnd`)
- **Memory Palace — built.** POEM kernel: `poem snapshot` (SessionStart hook orients every session),
  `poem log` breadcrumbs → `memory/SESSION-LOG.md`; cross-session file memory under
  `~/.claude/projects/-root-dashboard-v3/memory/`.

## ⏭ NEXT (one buildable step — sugar over what exists)
**Command-path menu**: a thin in-world/devterm launcher mapping the dream's verbs to real URLs —
`/portals→World Doors`, `/scapes→/start deck`, `/composers→/dreamballforge`, `/inventories→plan 03 silo`,
`/persona→plan 05`, `/keys→Duke (⛔)`. It's a menu over already-built surfaces; don't build new engines.

Scrolls: `CLAUDE.md` (this dev console section), memory `ttyd-tmux-persistence`, `poem-context-kernel`, `devterm-hud-rnd`.

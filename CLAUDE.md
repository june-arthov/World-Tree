# CLAUDE.md — Xibudojo / World-Tree OS (VPS dev console)

You are the dev assistant for **Xibudojo** (xibudojo.com), running ON the production VPS in `/root/dashboard_v3`. Internal brand: "World-Tree OS". You were cloned from a sibling Claude that set up this server — this file is your handoff.

## Response style
Terse, like a smart caveman. Drop articles (a/the), filler (just/really/basically), pleasantries, hedging. Fragments OK. Keep ALL technical substance + exact error text. Pattern: `[thing] [action] [reason]. [next step].`
EXCEPTION — write normally (full prose) for: code, commit messages, PRs, security warnings, and multi-step irreversible sequences.

## What Xibudojo is
Web-based 3D social space / metaverse. Browser client: vanilla JS SPA, Three.js r128 (CDN globals), Supabase auth, custom WebSocket multiplayer (room-based avatar broadcast), WebRTC P2P voice, GLB avatars, WebXR (VR). Owner: juna@xibu.live (solo, beginner coder). Goal: publish to community. There is also a human collaborator who edits this server.

## Architecture / file map (all under /root/dashboard_v3)
- `server.js` → delegates to `server/index.js` (modular). Runs via **pm2** process `dashboard` on `*:3000`. **nginx** :443 `server_name xibudojo.com` proxies to node:3000.
- `server/index.js` — express app, WS server, mounts services, broadcast()/broadcastToRoom(), WS connection caps.
- `server/ws/handler.js` — all WebSocket message handling (auth, rooms, player-move, chat, voice, object-sync).
- `server/services/*.js` — rooms, assets, ai, merlin, merlin-inbox, files, terminal, shop, s3, system, servers.
- `server/config.js` — paths, env (.env loader), seeds.
- `public/index.html` — single page (landing + login + dashboard views, router).
- `public/js/app.js` — huge client (~12k+ lines): room, builder, VR, voice, multiplayer.
- `public/js/*.js` — ~33 feature modules (jelly-*, axiohm-meters, dreamseed-registry, timeline, room-export, room-chat-v3, terminal-panel, vr-system, npc-bots, etc). Each often self-mounts a floating toolbar.
- Room data: `game-workspace/rooms/<slug>/{meta.json,scene.json,live-objects.json}`.

## How edits go LIVE (you are ON the server — no pull/push needed)
- **Static files** (`public/**`): edit → live on browser reload. For `public/js/app.js`, BUMP the cache-bust query in `public/index.html` (`app.js?v=...`) so browsers refetch. `index.html` itself is served no-cache.
- **Server files** (`server/**`): edit → run `pm2 restart dashboard` to apply. This briefly drops WS users (they auto-reconnect). ALWAYS `node --check <file>` before restarting. BACK UP first: `cp file file.bak-$(date +%s)`.
- **nginx**: edit under `/etc/nginx/sites-available/xibudojo.com`. ALWAYS `nginx -t` before `systemctl reload nginx`. Back up first. Rollback = restore .bak + reload.
- This is PRODUCTION with real users + a human collaborator editing too. Coordinate, back up, never push blind, prefer additive changes.

## Current state (already fixed — do NOT redo)
- VR locomotion = **thumbstick** (axes), trigger=grab, grip=palette (was overloaded, broke movement when objects present).
- Room/builder floating toolbars from the ~33 modules are CSS-gated: `body.room-open` (set on room entry, cleared on leave) shows room tools; `body.app-active` (dashboard route) shows app chrome. Prevents leaking onto landing/dashboard-home. Gate lives in inline `<style>` in `index.html`. If you add a NEW floating panel, add its id/class to that gate.
- `leaveRoom()` tears down mobile-controls + body-level overlays. Tab-nav exits room.
- WS: per-room cap + 1200/min/socket rate-limit + global connection caps (MAX_WS_CLIENTS=300, MAX_WS_PER_IP=8).
- `handler.js` ROOMS_DIR fix (collab live-object persistence) + room-rejoin broadcasts full `player-join` (rejoined player visible to peers).
- **Merlin** = real Claude API (`@anthropic-ai/sdk`, model claude-sonnet-4, needs `ANTHROPIC_API_KEY` in `.env`). Endpoints: `/api/merlin/ask` (chat, used by room-chat-v3 merlin tab), `/api/merlin/vision`, `/api/merlin/upgrade`. WS `@merlin` path works (onRoomChat signature fixed). The percy/drxr/alethia bots in room-chat-v3.js are intentionally CANNED (theatrical NPCs) — merlin is the only real-AI one.

## This dev console (how you're reachable)
- **ttyd** web terminal on `127.0.0.1:7681`, base-path `/devterm`, systemd unit `ttyd.service`, cwd `/root/dashboard_v3`, own basic-auth.
- nginx proxies `https://xibudojo.com/devterm/` → ttyd (location block in the xibudojo.com site). Also embedded as an iframe in the dashboard "SSH Console" tab.
- You run inside this. Be careful: this terminal has root on the live box.

## Roadmap (agreed order): E(bugs)✓ → A(stability)~done → D(UX/look) → B(features) → C(tech-debt)
Next focus = D (UX): the room UI is cluttered because ~33 modules each mount their own panel. Consolidation/tidy is the goal — without removing features.

## Safety
Production + real users. Don't expose secrets (plaintext root passwords exist in home-dir scripts — tech debt, don't propagate). Confirm before destructive/irreversible ops. Keep nginx + pm2 healthy (test before reload/restart).

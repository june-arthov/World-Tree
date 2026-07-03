# Plan 42 — BLEEVR auth (relay password/accounts) + devterm "B" module

Two tracks from Juna's ask: (A) put a password / account framework on the BLEEVR MCP relay;
(B) surface BLEEVR aspects/indicators inside the devterm terminal UI as a small top-right orange "B".

Grounding (read live 2026-07-03): relay = `/root/blenderz/server.js` :3181 (SEPARATE app — only
`build/` present, no `src/`, so its SvelteKit web client cannot be rebuilt here; but its build
already references `token` + `Origin`). devterm UI is injected by nginx `sub_filter` → `public/
devterm-mobile.js` (MY lane). Bridge health already = `tools/bridge-check.cjs` (4 layers).

---

## Track A — Auth on the MCP relay  (`/root/blenderz/server.js` — NOT my usual lane; needs Juna's go)

**Problem:** the relay trusts ANY socket that says `client:"bleevr-desktop"` (no secret), and forwards
ANY web client's JSON-RPC to the desktop — so a stranger could impersonate the desktop OR drive your
Blender. Fix = authenticate both roles.

**Constraint:** can't edit the web client's code (compiled build only). So the web side must be gated by
something it already sends (Origin, and possibly a token the build already carries).

### A1 — Shared-secret + same-origin gate (RECOMMENDED, immediate, small)
1. Add `BLEEVR_TOKEN` (random 32-byte hex) to the relay via `/root/blenderz/ecosystem.config.cjs` env.
2. In `server.js`:
   - **Desktop role:** `identify` must include `token === BLEEVR_TOKEN`, else reply `{type:'unauthorized'}`
     and close. Kills desktop impersonation. (Desktop is under Juna's control → easy to supply.)
   - **Web role / calls:** require the WS upgrade `Origin` to be `https://xibudojo.com` (blocks cross-site
     drivers) AND/OR the token if the build already sends one. First check live whether the real web app
     still connects; if it already sends a token, require it; if not, fall back to origin-only for web.
   - Optional hardening: reject the upgrade entirely if Origin is foreign.
3. Distribute: put `BLEEVR_TOKEN` on the desktop connector (env `BLEEVR_TOKEN`), update
   `blender-send.py` / the desktop snippet + `DESKTOP-AI-BRIDGE.md`.
4. Restart THEIR app carefully: `pm2 restart blenderz`, then `npm run bridge-check` (desktop must send
   token → still green). If the web `/blenderz/` breaks, revert the web-side requirement to origin-only.
5. Rollback: `pm2 restart blenderz` after `git`/backup restore of server.js (keep a `.bak`).

### A2 — Account / session framework (LATER, bigger — owner + SvelteKit source)
Real users/sessions/roles on BLEEVR. Reuse the dashboard's existing identity (vps_token / Supabase)
as the auth source rather than a second system. Needs the SvelteKit `src` (Juna/Mark's dev box) to wire
the web client. Scope as a follow-up; NOT a quick VPS patch. Filed as a `bd` issue.

**Recommendation:** ship A1 now (closes the impersonation + cross-site hole), defer A2.

---

## Track B — BLEEVR module in the devterm  (MY lane: `public/**` + dashboard `server/**`)

Small orange **B** top-right of `https://xibudojo.com/devterm/` → panel with live BLEEVR indicators +
quick actions. Mirrors the bridge-check in the terminal UI.

- **B1 — status endpoint.** `GET /api/bleevr/bridge-status` in `server/services/bleevr-bridge.js`:
  runs the same 4-layer probe (docker-blender · relay · desktop-online · merlin-inbox), **cached ~10s**
  (probe is 1–5s; don't hammer), returns `{overall, checks:[{key,label,ok,detail}]}`. `/api/bleevr/`
  is already auth-exempt.
- **B2 — the module.** `public/devterm-bleevr.js`: self-mounting orange **B** button (top-right, sane
  z-index, doesn't cover ttyd), click → panel showing the 4 indicators (green/red dots + detail) and
  quick links (open `/blenderz/`, `/api/bleevr/convert` note, copy the desktop connect snippet, chat).
  Polls B1 every ~10s; the B badge dot = overall status at a glance. Pure-helper self-test (`node`).
- **B3 — inject it.** One-line nginx `sub_filter` edit to also load `/devterm-bleevr.js?v=1`
  alongside `devterm-mobile.js`; `nginx -t` before `systemctl reload nginx`; back up the site file first.
  (Fallback with zero nginx change: have `devterm-mobile.js` append the `<script>` tag.)

**Verify B:** gate; curl `/devterm/` to confirm the script tag injected; `node public/devterm-bleevr.js`
self-test; load `/devterm/` in a browser for the B button + indicators (eyes — ttyd isn't in eyecheck).

---

## Order & gates
1. **B1 + B2 + B3** first — my lane, low risk, immediate value (indicators visible), nginx `-t` gated.
2. **A1** next — ONLY on Juna's explicit go (it edits `/root/blenderz` + restarts the `blenderz` pm2
   app + touches token distribution). Keep a server.js `.bak`; verify with bridge-check; revert path ready.
3. **A2** filed as a `bd` follow-up for the owner + SvelteKit source.

Boundaries: `web/` untouched throughout. `/root/blenderz` edited only in A, only with go, backup + verify.
Every dashboard change through the normal gate; nginx only after `nginx -t`.

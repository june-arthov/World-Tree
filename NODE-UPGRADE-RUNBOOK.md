# Node Upgrade Runbook — 20 → 22 LTS (deliberate, reversible, via mise)

> Status: **PLANNED, not executed.** Written 2026-06-26. Box still on Node 20.20.2.
> Do this as scheduled maintenance, not casually. Every step has a rollback.

## Why
Node 20 LTS maintenance is ending → no more security patches. Move to **Node 22 (Active LTS, supported into 2027)**. NOT 24 — 22 is the conservative pick for this box.

## Current state (the constraints that make this non-trivial)
- Node is **system-wide**: `/usr/bin/node` = v20.20.2 (apt/NodeSource). No version manager yet.
- **One node feeds 4 pm2 apps**: `dashboard` (this repo, :3000), `colyseus`, `dingdong`, `web`. A system bump moves them ALL at once.
- **Native modules** (ABI-bound — must be rebuilt on a major bump, else `NODE_MODULE_VERSION` mismatch on load): `node-pty` (the SSH-console terminal tab), `ssh2` + `cpu-features` (`*.node` binaries). Node 20 ABI=115, Node 22 ABI=127.
- Each app has its own `node_modules`, so native deps can be rebuilt per-app independently.

## Strategy: install 22 ALONGSIDE 20 with **mise**, migrate per-app via pm2 `interpreter`
Do NOT replace `/usr/bin/node` first. Install 22 with mise, point pm2 apps at the **absolute mise node path** one at a time (don't rely on shims/activation in pm2's non-interactive env), rebuild that app's native deps, smoke-test, move on. Rollback = repoint the interpreter back to `/usr/bin/node`. Cut over the system default LAST, only once all 4 apps run clean on 22.

Why mise over nvm: one static binary, installs land at a predictable path (`mise where node@22`), no per-shell function to source, and it can pin per-directory via `mise.toml` if wanted.

---

## Pre-flight (do BEFORE touching anything)
```bash
cd /root/dashboard_v3
git status -sb                 # clean-ish? note others' WIP
npm run gate                   # gate green before we start
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/api/health   # 200
pm2 save                       # snapshot current process list (restorable via pm2 resurrect)
pm2 list                       # record pids/restart counts as baseline
# build toolchain for native rebuilds (node-pty compiles from source on linux):
apt-get install -y build-essential python3 make g++   # usually already present
```

## Step 1 — install mise + Node 22 alongside (no system change yet)
```bash
curl https://mise.run | sh                 # installs to ~/.local/bin/mise
~/.local/bin/mise --version
# (optional, for interactive use) activate in this shell:
eval "$(~/.local/bin/mise activate bash)"

mise install node@22                        # installs latest 22.x
mise where node@22                          # -> /root/.local/share/mise/installs/node/22.x.x  (RECORD)
NODE22="$(mise where node@22)/bin/node"
NPM22="$(mise where node@22)/bin/npm"
$NODE22 -v                                  # v22.x.y
/usr/bin/node -v                            # STILL v20.20.2 — system untouched. Good.
```

## Step 2 — migrate `dashboard` first (smallest, best-understood, has the gate)
```bash
cd /root/dashboard_v3
# rebuild this app's native deps against Node 22 (use node22's npm so binaries match ABI 127):
rm -rf node_modules
$NPM22 install
$NODE22 -e 'require("node-pty"); require("ssh2"); console.log("native deps load OK on 22")'
$NPM22 run gate                             # lint+tests sanity under 22
```
Point pm2 at Node 22 for ONLY this app. Edit `ecosystem.config.js`, add to the `dashboard` app block (use the absolute path from Step 1 — substitute the real version):
```js
interpreter: '/root/.local/share/mise/installs/node/22.x.x/bin/node',
```
Then:
```bash
pm2 delete dashboard
pm2 start ecosystem.config.js --only dashboard
# verify:
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/api/health   # expect 200
pm2 logs dashboard --lines 30 --nostream                                    # no ABI/require errors
pm2 jlist | node -e 'let a=JSON.parse(require("fs").readFileSync(0));let d=a.find(x=>x.name=="dashboard");console.log("interpreter:",d.pm2_env.exec_interpreter||d.pm2_env.node_version)'
```
**Smoke-test the live features** (browser): dashboard loads, enter a room (WS connects), **open the SSH-console terminal tab and type a command** (this exercises node-pty under 22 — the #1 thing a major bump breaks), and confirm Merlin/AI chat. Watch `/root/.pm2/logs/dashboard-error.log` for `NODE_MODULE_VERSION` errors.

### Rollback for Step 2 (instant)
```bash
# remove the interpreter line from ecosystem.config.js, then rebuild for system node 20:
cd /root/dashboard_v3 && rm -rf node_modules && npm install
pm2 delete dashboard && pm2 start ecosystem.config.js --only dashboard
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/api/health   # back to 200
```

## Step 3 — migrate the other apps ONE AT A TIME
For each of `colyseus`, `dingdong`, `web` (find each app's cwd via `pm2 describe <name>`):
```bash
cd <app-cwd>
rm -rf node_modules && $NPM22 install       # or `bun install`, if that app uses bun
# add  interpreter: '<NODE22 path>'  to that app's pm2/ecosystem block
pm2 delete <name> && pm2 start <its ecosystem or script> --only <name>
# verify that app's own healthcheck/behavior + logs before moving to the next
```
> `web/` is human-owned (SvelteKit + bun). Coordinate before touching it — it uses bun, not npm, and has its own build. Don't migrate it unilaterally.

## Step 4 — (optional, LAST) make 22 the default + run pm2 under it
Only after all 4 apps run clean on 22 for a while. Then you can drop the per-app `interpreter` overrides:
```bash
mise use -g node@22                 # global default (writes ~/.config/mise/config.toml + shims)
# ensure mise is activated in root's shell profile so `node` resolves to 22:
echo 'eval "$(~/.local/bin/mise activate bash)"' >> ~/.bashrc
exec bash; node -v                  # v22 via mise shim
# re-spawn the pm2 daemon under the new node so it stops using /usr/bin/node:
pm2 save && pm2 update
# now remove the interpreter: lines from ecosystem files and restart each app to confirm
```
`/usr/bin/node` (20) stays installed as a fallback. After cutover, `pm2 save` again so a reboot restores the 22-based process list.

## Post-upgrade
- Bump the engines hint: add `"engines": { "node": ">=22" }` to package.json.
- Optional repo pin: `mise use node@22` in the repo writes `mise.toml` (`[tools] node = "22"`) — pins anyone with mise activated to 22 here. (Doesn't affect pm2's absolute-path interpreter; coordinate before committing it since others share the box.)
- Re-run `npm run gate`; consider raising eslint `ecmaVersion` if you adopt newer syntax.
- Note: Node 22 defines a global `WebSocket`, so the handler.js-style bug would be *masked* at runtime — KEEP the `no-restricted-globals` lint rule so it's still caught.
- `pm2 save`, verify all 4 healthchecks, watch logs for a day.

## Rollback (whole thing)
Per-app: drop the `interpreter:` line, `rm -rf node_modules && npm install` (rebuilds for system node 20), `pm2 delete <app> && pm2 start … --only <app>`. System default was never changed until Step 4, so until then rollback is just repointing interpreters. If Step 4 was done: `mise use -g node@20` (or just rely on `/usr/bin/node`), remove the mise activation line from `~/.bashrc`, `pm2 update` under node 20, restore interpreters or `pm2 resurrect` from the pre-upgrade `pm2 save`.

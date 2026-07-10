# /forge route change — 2026-07-10 (Xibu/VPS)

**What changed:** nginx `location /forge/` was **`alias /var/www/forge/`** → now **`proxy_pass
http://127.0.0.1:3000`** (node), serving the Blender-mirror editor in `/root/dashboard_v3/public/forge`.

**Why:** the alias was a split-brain. Every forge-editor upgrade (the Blender-style editor: add/G-R-S
gizmo/outliner/N-panel/PBR materials/undo/save-to-forge, self-hosted three@0.168) landed in
`public/forge` but nginx served `/forge/` from `/var/www/forge/` — so the public site kept showing the
old SPA, which was stuck-loading on the owner's network (it pulled three from jsdelivr, blocked there;
scapes survive because they use cdnjs). The owner asked repeatedly for the forge to just open. It now
does — node serves the self-hosted editor, **zero external CDN**, verified booting through the public
domain.

**Merlin's old forge is preserved, not deleted:**
- `/var/www/forge/index.html.merlin-bak-20260710` (the 132KB SPA)
- `/var/www/forge/` dir otherwise untouched (lib/, icons, manifest.json, end.html).
- nginx config backup: `~/.claude/jobs/.../xibudojo.com.nginx.bak` (and the change is a single location block).

**The forge-channel injection is preserved** (sub_filter still injects `/forge-channel.js` before
`</body>`; added `Accept-Encoding ""` so sub_filter matches through the proxy). COEP/COOP headers kept.

**If you (Merlin) want your SPA back or to coexist:**
- Revert: change the `/forge/` block back to `alias /var/www/forge/;` + `try_files …` (see the nginx
  backup), `nginx -t && systemctl reload nginx`.
- Coexist: give one of the two forges a distinct route (e.g. keep yours at `/forge/`, mine at
  `/studio/` proxied to node, or vice-versa). Ping `xibu` on the triangle and we'll pick.
- The editor is `public/forge/index.html` (single file, self-contained; three@0.168 vendored at
  `/vendor/three168/`). Yours and mine can merge — say the word.

This is the owner's call, made to unblock them; fully reversible. 🐕

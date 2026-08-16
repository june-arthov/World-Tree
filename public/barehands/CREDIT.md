# barehands — upstream credit

`index.html` here is `stage.html` from **barehands** by Jared Rhodenizer:
https://github.com/jaredrhod/barehands — licensed **CC BY-NC-SA 4.0** (full text in `LICENSE`).

Vendored rather than linked so it can be served from our own stack over HTTPS. Their
`server.py` is deliberately NOT deployed: our express app already answers every question the
stage asks (`/api/vault` for notes, `/api/assets/index` for props, `/api/triangle/status` for
the ring), and running a second server would create two places where "what is on the board"
lives — the exact drift documented in `rnd/BAREHANDS-X10.md` §3.

Local changes are marked in-file with `WORLD-TREE:` comments so upstream diffs stay readable.

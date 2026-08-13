# vps-mesh — coordination shapes only. NEVER a secret.

This folder holds the PLAN and CONFIG SHAPE for the VPS/desktop mesh. It never holds a password, a
private key, or any credential value.

- Private keys live at `~/.ssh/`, mode 0600, OUTSIDE this repo.
- Secret values live in env or a `*.private.env` file, gitignored.
- `.gitignore` already blocks `rnd/vps-mesh/secrets/`, `*.key`, `id_*`, `*.pem`, `*.private.env`.
- Every commit is secret-scanned before it lands.

If you are about to write a credential here, stop: it goes in `~/.ssh/` or env, and the plan
(`RALPH-PLAN.md`) references it by name, never by value.

# VPS backup

Two halves. Run `vps-backup-full.sh` first, then `mimir-filelevel.sh`.

## vps-backup-full.sh — the complete, restorable image

Writes `/root/vps-backup-<date>/`:

- `sanitized/` — every secret pattern stripped. Safe to copy anywhere.
- `secrets/`   — only the stripped material. **Local machine only, never pushed.**
- `meta/`      — docker inspect, pm2 jlist, systemd, dpkg -l, crontab, nginx -T, df, du.
                 Left untarred so it can be read without unpacking.
- `SHA256SUMS.txt`

`sanitized/` + `secrets/` together = a full restore. Download both to a machine
off the VPS and verify the checksums; that copy is the real backup.

Postgres is dumped with `pg_dumpall` (the container is live, so copying
`/var/lib/docker/volumes/wt-pgdata` would be a torn read). As of 2026-07-28 the
`worldtree` DB is schema-only — all four tables have 0 rows.

Excluded as regenerable (~12G): `.npm .bun .cache .rustup .cargo`, `node_modules`,
and `/root/wt-backup-work` (a derived clone of dashboard_v3).

## mimir-filelevel.sh — the off-site git copy

1. Runs `/root/wt-backup.sh` (dashboard_v3 with full history + LFS).
2. Builds a file tree of everything else and pushes it as an orphan branch
   `vps-full/<date>` to `worldtree-vps-backup`. Forgejo will not create a repo on
   push, hence a branch in the existing repo rather than a new one.

File-level on purpose: git dedupes unchanged files between runs, so each backup
costs the delta. Pushing tarballs instead would add ~7G every time, forever.

Not pushed (kept in the local archive only): `/home` (AMP instance state, high
churn binary), agent session state under `~/.claude` etc., and all secrets.

### Two silent failures this script now guards against

**Nested git repos.** A project that is itself a git repo makes the outer
`git add` record a bare gitlink (mode 160000) and drop every file. This hit
Dreamball on 2026-07-28: 1 index entry instead of 1839 files, 1.2G absent with
exit code 0 and no error. The script renames `.git` to `dot-git` so the whole
repo — history included — stores as ordinary blobs, and aborts if any nested
`.git` survives. Restore with `mv projects/<name>/dot-git projects/<name>/.git`.

**Project .gitignore hiding state.** The outer repo honours each project's own
`.gitignore`. Right for build output, wrong for data. Audit the ignored list after
a run (`git status --porcelain --ignored`) and force-add anything that is state.
Currently force-added: `Dreamball/jelly-server/data` (user dreamballs),
`percy-soul/memory`, `var-www/aepinoia/memory`. Deliberately left out:
`lightning-mesh/target` (310M Rust build), `Dreamball/.zig-cache` (30M),
`Dreamball/.svelte-kit` (25M), `metacoding/index.*.scip`,
`metacoding/.claude/worktrees`.

## Verifying a run

Do not trust the exit code — both failures above exited 0. Check:

    git ls-files -s | awk '$1==160000'      # must be empty
    git ls-files | wc -l                    # compare against the last run
    git ls-files | grep -c '\.key$'         # must be 0
    git status --porcelain --ignored        # anything here that is state?

## Not covered

Total disk loss on the VPS. That needs a provider-level snapshot from the
Hostinger panel — out of reach over SSH.

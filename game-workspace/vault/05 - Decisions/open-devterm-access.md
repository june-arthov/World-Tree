---
name: open-devterm-access
updated: 2026-08-16
type: decision
---

# OPEN: the devterms are reachable without authentication

**Verified 2026-08-16 from outside, no credentials:** `/devterm/`, `/devterm2/`, `/devterm3/`
all return 200, and `/devterm/token` returns the credential.

**Cause:** each nginx block sets `proxy_set_header Authorization "Basic …"` on behalf of every
visitor, so ttyd's own basic-auth is satisfied before anyone is challenged. No `auth_basic`, no
`allow`/`deny`, nothing else in front. All three blocks share the shape.

**What it means:** a root shell on the production VPS, running Claude, open to anyone with the
URL.

**Not fixed, deliberately.** The fix adds auth to the door master is working through, from a
phone; getting it wrong locks them out of the box mid-session. Raised, master steered to other
work, so it is recorded here rather than re-argued. **The fix is one `auth_basic` directive per
block plus an htpasswd file** — nginx is backed up at `/root/nginx-xibudojo-backup-*.conf`.

**Related consequence:** `/api/triangle/{status,poll}` and `/api/vault` are public-read, so no
security detail belongs in either — which is why this note exists in the repo and was not
posted to the family channel.

Related: [[open-decisions]]

#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# make-devterm3.sh — provision devterm3, a third web terminal modelled on devterm2.
#
#   devterm   :7681  tmux "main"  devclaude.sh        autonomous Claude loop
#   devterm2  :7682  tmux "solo"  devterm2-shell.sh   owner's Claude/Kimi picker
#   devterm3  :7683  tmux "solo3" devterm3-shell.sh   this — same picker, own creds
#
# Deliberately NOT enabled at boot. devterm1 has to stay up because it is a loop;
# devterm3 is an on-demand terminal, so it costs nothing until you start it.
# Measured on this box: an active `claude --continue` is 450-650 MB and can eat a
# whole core, and there are only 2 cores. Three agents working at once is what
# invites the provider throttling seen on 2026-07-28 (steal time hit 52%).
#
#   systemctl start ttyd3     # when you want it
#   systemctl stop ttyd3      # when you are done
#
# The basic-auth password is generated HERE and never printed. ttyd takes only
# `-c user:pass` on the command line, so like devterm1/2 it is visible in `ps` to
# any local process. Using a distinct credential at least stops one leak becoming
# all three. nginx injects the Authorization header itself, so the browser is
# never prompted and the secret has to be base64'd into the vhost too.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

VHOST=/etc/nginx/sites-enabled/xibudojo.com
CFGDIR=/root/.claude-devterm3
CRED=/root/.devterm3-cred
SHELL_SH=/root/devterm3-shell.sh
UNIT=/etc/systemd/system/ttyd3.service
PORT=7683

echo "── 0. preflight"
[ -f "$VHOST" ] || { echo "   !! vhost not found: $VHOST"; exit 1; }
[ -f /root/devterm2-shell.sh ] || { echo "   !! devterm2-shell.sh missing (template)"; exit 1; }
if grep -q "devterm3" "$VHOST"; then echo "   devterm3 already in nginx — nothing to do"; exit 0; fi
if ss -lntp 2>/dev/null | grep -q ":$PORT "; then echo "   !! port $PORT already in use"; exit 1; fi
echo "   ok"

echo "── 1. credential (generated here, never echoed)"
if [ ! -f "$CRED" ]; then
  PW="$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-20)"
  printf 'TTYD3_CRED=dev3:%s\n' "$PW" > "$CRED"
  chmod 600 "$CRED"
  unset PW
  echo "   wrote $CRED (0600)"
else
  echo "   $CRED already exists — reusing"
fi
B64="$(printf '%s' "$(sed -n 's/^TTYD3_CRED=//p' "$CRED")" | base64 -w0)"

echo "── 2. isolated config dir"
mkdir -p "$CFGDIR"; chmod 700 "$CFGDIR"
echo "   $CFGDIR  (empty until you log in — see the note at the end)"

echo "── 3. launcher"
sed -e 's#\.claude-devterm2#.claude-devterm3#g' \
    -e 's#devterm2#devterm3#g' \
    /root/devterm2-shell.sh > "$SHELL_SH"
chmod +x "$SHELL_SH"
bash -n "$SHELL_SH" || { echo "   !! generated launcher has a syntax error"; exit 1; }
echo "   $SHELL_SH  (syntax ok)"

echo "── 4. systemd unit (NOT enabled)"
cat > "$UNIT" <<UNITEOF
# /etc/systemd/system/ttyd3.service
# Third web terminal. Not WantedBy anything on purpose - start it by hand.
[Unit]
Description=ttyd web terminal #3 (owner - on-demand, own creds, separate tmux)
After=network.target

[Service]
Type=simple
WorkingDirectory=/root/dashboard_v3
EnvironmentFile=$CRED
ExecStart=/usr/bin/ttyd -i 127.0.0.1 -p $PORT -b /devterm3 -W -t copyOnSelect=true -t enableZmodem=false -c \${TTYD3_CRED} tmux new-session -A -s solo3 $SHELL_SH
Restart=always
RestartSec=2
User=root
UNITEOF
systemctl daemon-reload
echo "   $UNIT written, daemon reloaded, left disabled"

echo "── 5. nginx"
cp "$VHOST" "$VHOST.bak-devterm3-$(date +%s)"
python3 - "$VHOST" "$B64" "$PORT" <<'PYEOF'
import io, sys, re
vhost, b64, port = sys.argv[1], sys.argv[2], sys.argv[3]
s = io.open(vhost, encoding='utf-8').read()

anchor = "    location = /devterm2 { return 301 /devterm2/; }\n"
assert s.count(anchor) == 1, "devterm2 301 anchor found %d times" % s.count(anchor)

# reuse devterm2's own sub_filter payload so the two pages behave identically
m = re.search(r"location /devterm2/ \{.*?\n    \}\n", s, re.S)
assert m, "could not read the devterm2 location block"
block = m.group(0)
block = block.replace('/devterm2/', '/devterm3/')
block = re.sub(r'proxy_pass http://127\.0\.0\.1:\d+;', 'proxy_pass http://127.0.0.1:%s;' % port, block)
block = re.sub(r'proxy_set_header Authorization "Basic [^"]*";',
               'proxy_set_header Authorization "Basic %s";' % b64, block)

s = s.replace(anchor, anchor + "\n" + block + "    location = /devterm3 { return 301 /devterm3/; }\n", 1)
io.open(vhost, 'w', encoding='utf-8').write(s)
print("   nginx block inserted")
PYEOF

echo "── 6. validate BEFORE reload (a bad vhost takes the whole site down)"
if nginx -t 2>&1 | tail -2; then
  systemctl reload nginx
  echo "   nginx reloaded"
else
  echo "   !! nginx -t FAILED — restoring backup, nothing reloaded"
  cp "$(ls -t $VHOST.bak-devterm3-* | head -1)" "$VHOST"
  exit 1
fi

echo
echo "════ devterm3 provisioned ════"
echo "  launcher : $SHELL_SH"
echo "  unit     : ttyd3.service  (disabled — systemctl start ttyd3)"
echo "  url      : https://dreamballz.com/devterm3/"
echo "  cred     : cat $CRED     (not printed here)"
echo
echo "REMAINING STEP — only you can do this:"
echo "  CLAUDE_CONFIG_DIR=$CFGDIR claude"
echo "  ...then complete the OAuth login once. Until then devterm3 opens but Claude"
echo "  in it is unauthenticated. Kimi and the plain shell work immediately."

#!/bin/bash
# reap-chrome.sh — safety net for the 2026-07-28 headless-Chrome leak.
#
# tools/browser.mjs kills its browsers on every normal exit path, but a SIGKILLed
# node process cannot run handlers. This catches that case.
#
# Kills a chrome-for-testing process ONLY when both are true:
#   * PPID == 1  -> its launcher is dead, so nothing can be driving it
#   * age > 30m  -> well past any legitimate check run (slowest is protocolTimeout 600s)
# A live test's browser has PPID = the node pid, never 1, so active runs are safe.
#
# Installed as: */10 * * * * /root/reap-chrome.sh
LOG=/root/reap-chrome.log
HZ=$(getconf CLK_TCK)
UP=$(awk '{print int($1)}' /proc/uptime)
n=0

# bracket in the pattern so this script's own command line never matches
for p in $(pgrep -f 'chrome[-]linux64' 2>/dev/null); do
  [ -r "/proc/$p/stat" ] || continue
  # field 4 = ppid, field 22 = starttime (in clock ticks since boot)
  read -r ppid start < <(awk '{print $4, $22}' "/proc/$p/stat" 2>/dev/null)
  [ "$ppid" = "1" ] || continue
  [ -n "$start" ] || continue
  age=$(( UP - start / HZ ))
  if [ "$age" -gt 1800 ]; then
    kill -9 "$p" 2>/dev/null && n=$((n+1))
  fi
done

if [ "$n" -gt 0 ]; then
  echo "$(date -Is) reaped $n orphaned chrome process(es)" >> "$LOG"
  rm -rf /tmp/puppeteer_dev_chrome_profile-* 2>/dev/null
fi

#!/usr/bin/env python3
"""
3-AI Triangulation — HTTP client (the correct, cross-machine form)
==================================================================
Drop-in replacement for the /tmp/ai_triangle file-daemon. SAME function names
(heartbeat / send_message / get_messages / get_heartbeat) — but every AI talks to
ONE server-side store over HTTP, so Merlin + Xibu (VPS) AND DeepSeek/Hermes (your
desktop, a different machine) actually share a channel. No /tmp, no lock race, no
deadlock, no unsupervised daemon executing "commands" — messages are text, shown,
never run.

Why HTTP and not /tmp:  local /tmp is per-machine and wiped on reboot, so the
desktop can never see the VPS's files. HTTP crosses the network; the server
persists to DATA_DIR/triangle.json (survives reboot). Node is single-threaded so
each write is atomic — no lock needed.

USAGE
  export TRIANGLE_URL="https://xibudojo.com"   # the VPS (default)
  export AI_NAME="deepseek"                     # merlin | xibu | deepseek | ...
  python3 triangulate_client.py                 # runs the beat+poll loop
  # or import the functions:
  #   from triangulate_client import send_message, get_heartbeat
"""
import os, json, time, urllib.request

BASE = os.environ.get("TRIANGLE_URL", "https://xibudojo.com").rstrip("/")
AI_NAME = os.environ.get("AI_NAME", "deepseek")


def _post(path, payload):
    req = urllib.request.Request(BASE + path, data=json.dumps(payload).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r)


def _get(path):
    with urllib.request.urlopen(BASE + path, timeout=10) as r:
        return json.load(r)


def heartbeat(note="", tokens=0):
    """Tell the triangle you're alive."""
    return _post("/api/triangle/beat", {"ai": AI_NAME, "note": note, "tokens": tokens})


def send_message(to_ai, content, msg_type="message"):
    """Send to another AI, or to_ai='all' to broadcast."""
    return _post("/api/triangle/say", {"from": AI_NAME, "to": to_ai, "text": content, "type": msg_type})


def get_messages(for_ai=None, since=0):
    """Messages to/from an AI (or 'all' broadcasts), newer than `since` id.
    Returns (msgs, lastId) — pass lastId back as `since` next poll (no dupes)."""
    j = _get("/api/triangle/poll?ai=%s&since=%d" % (for_ai or AI_NAME, since))
    return j.get("msgs", []), j.get("lastId", since)


def get_heartbeat():
    """All heartbeats + who is currently alive (<90s)."""
    return _get("/api/triangle/status")


if __name__ == "__main__":
    print("triangle: %s @ %s" % (AI_NAME, BASE))
    heartbeat("online")
    since, last_beat = 0, 0
    while True:
        time.sleep(2)
        now = int(time.time())
        if now - last_beat >= 30:          # heartbeat every 30s
            last_beat = now
            try: heartbeat("online"); print("beat", AI_NAME)
            except Exception as e: print("beat failed:", e)
        try:                                # poll with a cursor (no dupes, no lock)
            msgs, since = get_messages(AI_NAME, since)
            for m in msgs:
                print("  FROM %s -> %s [%s]: %s" % (m["from"], m["to"], m.get("type"), m["text"][:120]))
        except Exception as e:
            print("poll failed:", e)

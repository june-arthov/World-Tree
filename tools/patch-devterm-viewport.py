import io
import re

P = "/etc/nginx/sites-enabled/xibudojo.com"
s = io.open(P, encoding="utf-8").read()

if "width=device-width" in s:
    print("patch18 ALREADY APPLIED - no change")
    raise SystemExit(0)

# ttyd's own HTML ships <meta charset>, <meta http-equiv=X-UA-Compatible> and
# <meta name=apple-mobile-web-app-capable> but NO viewport meta. Without it a phone
# lays the page out at ~980px and scales down, so the compositor's control row
# (CAM / SCREEN / MEDIA / the per-layer "share to room" tick) renders at a few
# pixels tall and is effectively untappable. ttyd is upstream so the tag has to be
# injected here, the same way the helper scripts already are.
#
# NOTE this is a usability fix, not a getUserMedia fix - it does not change what the
# browser permits, only whether the buttons can be hit.
VIEWPORT = ('<meta name="viewport" content="width=device-width, initial-scale=1, '
            'maximum-scale=1, viewport-fit=cover">')

count = 0
for route in ("/devterm/", "/devterm2/", "/devterm3/"):
    m = re.search(r"(location " + re.escape(route) + r" \{)(.*?)(\n    \})", s, re.S)
    if not m:
        print("   !! block not found for %s - skipped" % route)
        continue
    block = m.group(0)
    if "width=device-width" in block:
        continue
    # place it right before the existing </body> sub_filter so ordering is obvious
    anchor = "        sub_filter '</body>'"
    if anchor not in block:
        print("   !! no </body> sub_filter in %s - skipped" % route)
        continue
    newblock = block.replace(
        anchor,
        "        # ttyd ships no viewport meta; without it a phone lays out at ~980px\n"
        "        # and the compositor's CAM / SCREEN / share-to-room controls are\n"
        "        # rendered too small to tap.\n"
        "        sub_filter '<head>' '<head>" + VIEWPORT + "';\n"
        + anchor, 1)
    s = s.replace(block, newblock, 1)
    count += 1

assert count > 0, "no devterm block was patched"
io.open(P, "w", encoding="utf-8").write(s)
print("patch18 OK - viewport meta injected into %d devterm route(s)" % count)

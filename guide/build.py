#!/usr/bin/env python3
"""Assemble the OEL guide: oel-guide.html (stand-alone, works offline) and artifact.html (for publishing)."""
import base64, json, subprocess, sys
from pathlib import Path
H = Path(__file__).resolve().parent
if "--no-layout" not in sys.argv:
    subprocess.run([sys.executable, str(H / "gen_layout.py")], check=True)
subprocess.run(["node", str(H / "test.js")], check=True)
layout = json.loads((H / "layout.json").read_text())
data = dict(layout=layout, rom=base64.b64encode((H.parent / "bcd7seg_rom.bin").read_bytes()[:16]).decode())
src = lambda n: (H / "src" / n).read_text()
own = "<script>window.GUIDE=" + json.dumps(data, separators=(",", ":")) + ";</script>\n" + \
      "".join(f"<script>\n{src(n)}\n</script>\n" for n in ("sim.js", "content.js", "scene.js", "app.js"))
page = src("page.html")
cdn = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>\n'
(H / "artifact.html").write_text(page.replace("<!--SCRIPTS-->", cdn + own))
head, body = page.split("<div id=\"app\">", 1)
alone = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
         '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
         '<style>:root{padding:env(safe-area-inset-top,0) 0 env(safe-area-inset-bottom,0)}body{margin:0}'
         'img{max-width:100%}[hidden]{display:none!important}</style>\n' + head + '</head>\n<body>\n<div id="app">' +
         body.replace("<!--SCRIPTS-->", "<script>\n" + src("three.min.js") + "\n</script>\n" + own) + "</body>\n</html>\n")
(H / "oel-guide.html").write_text(alone)
for f in ("artifact.html", "oel-guide.html"):
    print(f, f"{(H / f).stat().st_size / 1024:.0f} KB")

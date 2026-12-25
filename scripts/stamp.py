"""Beri penanda versi (hash isi file) pada semua file web, lalu tulis version.json.

Tanpa penanda ini browser dan cache GitHub Pages bisa terus memakai file lama.
version.json dipakai halaman yang sedang terbuka untuk memberi tahu ada versi baru.
Jalankan setiap kali mengubah file web:
    python3 scripts/stamp.py
"""
import hashlib
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
TAGS = ["style.css", "config.js", "programs.js", "scenes.js"]
LOADED = ["app.js"] + sorted(str(p.relative_to(ROOT)) for p in ROOT.glob("data/*/*.js"))


def digest(name):
    return hashlib.sha1((ROOT / name).read_bytes()).hexdigest()[:10]


def stamp():
    index = ROOT / "index.html"
    html = index.read_text(encoding="utf-8")
    for name in TAGS:
        html, n = re.subn(r'"' + re.escape(name) + r'(\?v=[0-9a-f]*)?"', f'"{name}?v={digest(name)}"', html)
        if n != 1:
            raise SystemExit(f"{name}: ditemukan {n} kali di index.html, seharusnya 1")
    versions = {name: digest(name) for name in LOADED}
    html = re.sub(r"window\.VERSI = \{.*?\};", "window.VERSI = {};", html)
    build = hashlib.sha1((html + json.dumps(versions)).encode()).hexdigest()[:10]
    versions["build"] = build
    html = html.replace("window.VERSI = {};", "window.VERSI = " + json.dumps(versions) + ";")
    index.write_text(html, encoding="utf-8")
    (ROOT / "version.json").write_text(json.dumps({"build": build}) + "\n", encoding="utf-8")
    print("versi", build)


if __name__ == "__main__":
    stamp()

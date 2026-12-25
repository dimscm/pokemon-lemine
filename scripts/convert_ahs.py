"""Ubah seed outlet AHS (JSON dari nearby-outlet-finder) menjadi data/ahs/outlets.js.

    python3 scripts/convert_ahs.py seed-outlets.json seed-ahs.json
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
COLS = {"id": "id", "Kode Outlet": "outlet_code", "Nama Toko": "name", "Alamat": "address", "Kelurahan": "kelurahan",
        "Kecamatan": "kecamatan", "Kota": "city", "Sales": "salesman", "Rayon": "rayon", "Kategori": "category",
        "latitude": "latitude", "longitude": "longitude", "Telepon": "phone", "Baru": "is_new"}


def cell(o, k):
    v = o.get(k)
    if k == "is_new":
        return "Ya" if v else ""
    return v if isinstance(v, (int, float)) else str(v or "").strip()


rows = []
for path in sys.argv[1:]:
    for o in json.loads(pathlib.Path(path).read_text(encoding="utf-8")):
        if o.get("is_active", True):
            rows.append([cell(o, k) for k in COLS.values()])
out = ROOT / "data/ahs/outlets.js"
out.write_text("window.OUTLET_DATA=" + json.dumps({"cols": list(COLS), "rows": rows}, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print(len(rows), "outlet AHS")

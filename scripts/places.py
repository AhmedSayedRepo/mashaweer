#!/usr/bin/env python3
"""Writes packages/mobile/assets/places.json: the streets, areas and public places that the shop app suggests
while an address is typed. The list ships inside the app, so no search service is asked, nothing is paid,
and what a shop types about a customer never leaves the phone.

    pip install pyarrow
    python3 scripts/places.py [release]     # e.g. 2026-12-16.0; without it, the newest

Run it again when a new area opens (widen BOX) or every few months for new shops and streets.
Source: Overture Maps (https://docs.overturemaps.org/attribution/). Streets and areas in it come from
OpenStreetMap (ODbL: credit it, and share this list with whoever asks for it); places are CDLA-Permissive.
"""
import json, math, os, re, struct, sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlparse

import pyarrow.dataset as ds
import pyarrow.fs as fs

# West, south, east, north: Hadayek El Ahram and what a courier reaches around it.
BOX = (31.05, 29.93, 31.15, 30.01)
# Overture's own guess that a place exists. Under this, many are closed or in the wrong spot.
MIN_CONFIDENCE = 0.5
OUT = Path(__file__).resolve().parent.parent / "packages/mobile/assets/places.json"
BUCKET = "overturemaps-us-west-2/release"


def storage():
    proxy = urlparse(os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or "")
    options = {"scheme": proxy.scheme, "host": proxy.hostname, "port": proxy.port} if proxy.hostname else None
    ca = os.environ.get("SSL_CERT_FILE")
    return fs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=options, **({"tls_ca_file_path": ca} if ca else {}))


def load(s3, release, theme, kind, columns):
    data = ds.dataset(f"{BUCKET}/{release}/theme={theme}/type={kind}/", filesystem=s3, format="parquet")
    f = ds.field
    inside = (f("bbox", "xmin") < BOX[2]) & (f("bbox", "xmax") > BOX[0]) & (f("bbox", "ymin") < BOX[3]) & (f("bbox", "ymax") > BOX[1])
    return data.to_table(columns=columns, filter=inside).to_pylist()


def clean(text):
    return re.sub(r"\s+", " ", text or "").strip(" ،,.-|_")


def key(text):
    text = re.sub(r"[\u064b-\u0652\u0640]", "", text.lower())
    for a, b in (("أإآ", "ا"), ("ى", "ي"), ("ة", "ه")):
        text = re.sub(f"[{a}]", b, text)
    return re.sub(r"[\W_]+", "", text)


def meters(a, b):
    return math.hypot((a[0] - b[0]) * 111_320, (a[1] - b[1]) * 111_320 * math.cos(math.radians(a[0])))


def name_of(row):
    names = row["names"] or {}
    return clean(dict(names.get("common") or []).get("ar") or names.get("primary"))


def middle(row):
    b = row["bbox"]
    return ((b["ymin"] + b["ymax"]) / 2, (b["xmin"] + b["xmax"]) / 2)


def line_points(wkb):
    """The corners of a WKB LineString, as (lat, lng)."""
    order = "<" if wkb[0] == 1 else ">"
    kind, count = struct.unpack_from(order + "II", wkb, 1)
    assert kind == 2, kind
    flat = struct.unpack_from(f"{order}{2 * count}d", wkb, 9)
    return [(flat[i + 1], flat[i]) for i in range(0, 2 * count, 2)]


def streets(rows):
    """One entry per street: a street is many short pieces, and one name can be several streets."""
    by_name = defaultdict(list)
    for r in rows:
        if r["subtype"] == "road" and name_of(r):
            by_name[key(name_of(r))].append((name_of(r), line_points(r["geometry"])))
    for pieces in by_name.values():
        groups = []
        for name, points in pieces:
            near = [g for g in groups if any(meters(p, q) < 250 for p in points for q in g[1])]
            merged = (name, points + [p for g in near for p in g[1]])
            groups = [g for g in groups if g not in near] + [merged]
        for name, points in groups:
            center = (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))
            # On the street itself, not in the middle of its curve.
            yield name, "", min(points, key=lambda p: meters(p, center)), 0


def places(rows, street_names):
    kept = defaultdict(list)
    for r in sorted(rows, key=lambda r: -(r["confidence"] or 0)):
        name = name_of(r)
        # Someone made a page for the street itself: the street is already in the list.
        if not name or key(name) in street_names or (r["confidence"] or 0) < MIN_CONFIDENCE or r.get("operating_status") == "permanently_closed":
            continue
        at = middle(r)
        if any(meters(at, other) < 300 for other in kept[key(name)]):
            continue
        kept[key(name)].append(at)
        address = clean(((r["addresses"] or [{}])[0] or {}).get("freeform"))
        yield name[:80], "" if key(address) == key(name) else address[:120], at, 2


def main():
    s3 = storage()
    release = sys.argv[1] if len(sys.argv) > 1 else sorted(f.base_name for f in s3.get_file_info(fs.FileSelector(BUCKET)))[-1]
    roads = list(streets(load(s3, release, "transportation", "segment", ["names", "subtype", "bbox", "geometry"])))
    rows = [
        *roads,
        *((name_of(r), "", middle(r), 1) for r in load(s3, release, "divisions", "division", ["names", "subtype", "bbox"]) if name_of(r) and r["subtype"] not in ("country", "region", "county")),
        *places(load(s3, release, "places", "place", ["names", "addresses", "confidence", "operating_status", "bbox"]), {key(r[0]) for r in roads}),
    ]
    rows.sort(key=lambda r: (r[3], r[0], r[2]))
    lines = [json.dumps([n, d, k, round(lat, 5), round(lng, 5)], ensure_ascii=False, separators=(",", ":")) for n, d, (lat, lng), k in rows]
    OUT.write_text('{"release":"%s","places":[\n%s\n]}\n' % (release, ",\n".join(lines)), encoding="utf-8")
    print(f"{len(lines)} entries, {OUT.stat().st_size // 1024} KB, release {release}")


if __name__ == "__main__":
    main()

"""Optional independent reference for five unmodified Tiana's Closet A0 PDFs.
See docs/field-check.md. The path numbers refer to the published first pages.
"""
import json
import math
from pathlib import Path
import pymupdf

WORK = Path("work")
MM = 25.4 / 72


def length(seg):
    assert seg[0] == "l"
    return abs(seg[1] - seg[2]) * MM


def belinda(path, backwards):
    # Walk from the hem up to the armhole. The PDF stores a polyline.
    pts = [s[1] for s in path] + [path[-1][-1]]
    if backwards:
        pts.reverse()
    start, = [i for i, (p, q) in enumerate(zip(pts, pts[1:]))
              if 350 < (p.y - q.y) * MM < 415 and abs(p.x - q.x) < 1]
    i = start
    run = 0
    sections = []
    while i + 2 < len(pts):
        a, b, c = pts[i:i+3]
        if abs(abs(a-c) * MM - 2) < 0.02 and 6 < abs(a-b) * MM < 8:
            half = abs(a-c) * MM / 2
            sections.append(run + half)
            run = half
            i += 2
            continue
        run += abs(a-b) * MM
        if len(sections) == 2 and abs(c.x-b.x) > abs(c.y-b.y):
            return sections + [run]
        i += 1
    raise ValueError("Armhole missing")


def reference(model, layers):
    if model == "p20coco":
        return [[length(s) for s in layers[i] if 180 < length(s) < 230 and abs(s[1].x-s[-1].x)<1] for i in [1,7]]
    if model == "p20belinda":
        return belinda(layers[7], False), belinda(layers[14], True)
    if model == "p20sandy":
        return [length(layers[1][-4])], [length(layers[7][1])+length(layers[7][4])]
    if model == "p20mariam":
        # A single printed contour. Stop at the centre of the slit mark.
        result = []
        for index in [4, 5]:
            side, = [s for s in layers[index] if 202 < length(s) < 210 and abs(s[1].x-s[2].x)<5 and s[1].x*MM>240]
            result.append([length(side) + 1])
        return result
    return [[length(s) for s in layers[i] if 600 < length(s) < 710 and abs(s[1].x-s[2].x)*MM > 20] for i in [1, 3]]


for key in ["p20belinda", "p20sandy", "p20mariam", "lallie", "p20coco"]:
    pdf = pymupdf.open(WORK / (key + ".pdf"))
    paths = pdf[0].get_drawings()
    data = json.loads((WORK / (key + ".result20.json")).read_text(encoding="utf8"))
    errors = []
    assert len(set(s["name"] for s in data["sizes"])) == 10
    for s in data["sizes"]:
        layers = [p["items"] for p in paths if p["layer"] == s["name"]]
        for col, expected in zip("ab", reference(key, layers)):
            actual = [float(row[col]) for row in s["sections"]]
            assert len(expected) == len(actual)
            errors.extend(abs(x-y) for x, y in zip(expected, actual))
    print(key, len(errors), "readings, max difference (mm)", round(max(errors), 6))
    assert max(errors) < 0.011

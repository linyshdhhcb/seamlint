"""Compare browser-recovered SVG outlines against independently extracted A0 geometry.

Optional local check. See docs/pdf-tiles.md for the publisher originals.
"""

import json
import re
from pathlib import Path

import numpy as np
import pymupdf


WORK = Path("work")
T = np.linspace(0, 1, 1025)
BEZIER = np.stack([(1-T)**3, 3*(1-T)**2*T, 3*(1-T)*T*T, T**3], axis=1)


def originals(name, layers):
    with pymupdf.open(WORK / (name + ".pdf")) as doc:
        for page in doc:
            for path in page.get_drawings():
                if path["type"] != "s" or path["layer"] not in layers:
                    continue
                segments = []
                for op, *points in path["items"]:
                    if op == "re":
                        rect = points[0]
                        pts = [rect.tl, rect.tr, rect.br, rect.bl, rect.tl]
                        segments.extend(np.array([list(a), list(b)]) for a, b in zip(pts, pts[1:]))
                    elif op in ("l", "c"):
                        segments.append(np.array([list(p) for p in points]))
                    else:
                        raise ValueError(op)
                if len(segments) < 2 or np.linalg.norm(segments[0][0] - segments[-1][-1]) > 0.15:
                    continue
                length = 0
                for s in segments:
                    samples = BEZIER @ s if len(s) == 4 else s
                    length += np.linalg.norm(np.diff(samples, axis=0), axis=1).sum()
                yield path["layer"], length * 25.4 / 72, np.concatenate(segments) * 25.4 / 72


def controls(d):
    coords = np.array([float(n) for n in re.findall(r"-?\d+(?:\.\d+)?(?:e[+-]?\d+)?", d)]).reshape(-1, 2)
    i = 1
    points = []
    for cmd in re.findall("[LC]", d):
        count = 1 if cmd == "L" else 3
        points.extend(coords[i-1:i+count])
        i += count
    assert i == len(coords)
    return np.array(points)


def signature(points):
    # Invariant to rotation, starting point and placement on a different page.
    return np.sort(np.linalg.norm(points[:, None, :] - points[None, :, :], axis=2).flatten())


def compare(name, source, expected):
    data = json.loads((WORK / (name + "4.joined.json")).read_text(encoding="utf8"))
    assert len(data) == expected
    refs = list(originals(source, {o["layer"] for o in data}))
    errors = []
    for o in data:
        points = controls(o["d"])
        candidates = [(abs(length - o["perimeter"]), i) for i, (layer, length, pts)
                      in enumerate(refs) if layer == o["layer"] and len(pts) == len(points)]
        delta, index = min(candidates)
        _, _, reference = refs.pop(index)
        control_error = abs(signature(points) - signature(reference)).max()
        errors.append((delta, control_error))
    largest = np.max(errors, axis=0)
    print(name, len(data), "max perimeter / control distance error (mm)", largest)
    assert max(largest) < 0.01
    # Jolene repeats a pair of outlines per size on both A0 sheets.
    assert len(refs) == (20 if name == "jolene" else 0)


for model, source, expected in [
    ("lallie", "lallie", 120), ("jolene", "jolene", 80),
    ("laura", "laura0", 120), ("sandy", "sandy0", 60), ("sasha", "sasha0", 60),
]:
    compare(model, source, expected)

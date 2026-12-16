"""Fetch pinned examples and compute independent reference values. Python 3.10+."""
import csv
import hashlib
import json
import math
import pathlib
import urllib.parse
import urllib.request

root = pathlib.Path(__file__).resolve().parents[1]
examples = root / 'examples/garments'
examples.mkdir(exist_ok=True)
manifest = json.loads((root / 'scripts/garments.json').read_text())
samples = {'gpg/tee', 'gc/hoody_mean_specification', 'gc/dress_pencil_specification', 'fc/dress'}


def fetch(key, source, path, digest):
    file = root / 'work' / key / pathlib.Path(path).name
    if not file.exists():
        url = 'https://raw.githubusercontent.com/{repo}/{commit}/'.format(**source)
        data = urllib.request.urlopen(url + urllib.parse.quote(path), timeout=30).read()
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)
    raw = file.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f'Unexpected contents of {file}')
    return raw


def length(panel, index, mm):
    # Work entirely in source coordinates. Integrate the edge-local derivative
    # in the complex plane without constructing any SVG paths or laying out panels.
    edge = panel['edges'][index]
    a, b = [complex(*panel['vertices'][i]) for i in edge['endpoints']]
    chord = abs(b - a)
    curve = edge.get('curvature')
    if not curve:
        return chord * mm
    if isinstance(curve, list):
        controls = [complex(*curve)]
    elif curve['type'] == 'circle':
        radius, large, _ = curve['params']
        angle = 2 * math.asin(chord / (2 * radius))
        return mm * radius * (2 * math.pi - angle if large else angle)
    else:
        controls = [complex(*c) for c in curve['params']]

    def speed(t):
        u = 1 - t
        p = controls[0]
        if len(controls) == 1:
            return 2 * abs(u * p + t * (1 - p))
        q = controls[1]
        return 3 * abs(u*u*p + 2*u*t*(q-p) + t*t*(1-q))

    n = 4096
    area = speed(0) + speed(1)
    area += math.fsum((4 if i % 2 else 2) * speed(i / n) for i in range(1, n))
    return chord * mm * area / (3 * n)


def reference(data, name):
    props = data['properties']
    assert props['curvature_coords'] == 'relative'
    mm = 1000 / props['units_in_meter']
    panels = data['pattern']['panels']
    for i, (left, right) in enumerate(data['pattern']['stitches']):
        a, b = panels[left['panel']], panels[right['panel']]
        ai, bi = left['edge'], right['edge']
        u, v = a['edges'][ai]['endpoints']
        # Move the endpoint away from its start. When another edge shares
        # the vertex (e.g. a dart), recompute both sides after the edit.
        start, end = (complex(*a['vertices'][j]) for j in (u, v))
        old = a['vertices'][v]
        x, y = length(a, ai, mm), length(b, bi, mm)
        values = [x, y, x - y]
        for shift in [1, 8]:
            moved = end + (end - start) / abs(end - start) * shift / mm
            a['vertices'][v] = [moved.real, moved.imag]
            values.append(length(a, ai, mm) - length(b, bi, mm))
            a['vertices'][v] = old
        yield [name, i, left['panel'], ai, right['panel'], bi, *[f'{v:.7f}' for v in values]]


def main():
    fixtures, notices = {}, []
    with (root / 'docs/garments.csv').open('w', newline='', encoding='utf8') as report:
        writer = csv.writer(report, lineterminator='\n')
        writer.writerow('file,stitch,panel_a,edge_a,panel_b,edge_b,a_mm,b_mm,delta_mm,move_1_mm,move_8_mm'.split(','))
        for key, source in manifest.items():
            for path, digest in source['files'].items():
                raw = fetch(key, source, path, digest)
                if path == 'LICENSE':
                    notices.append(source['repo'] + '\n\n' + raw.decode().strip())
                    continue
                data = json.loads(raw)
                name = key + '/' + pathlib.Path(path).stem
                if key != 'fc':
                    writer.writerows(reference(data, name))
                    data = {k: data[k] for k in ['properties', 'pattern']}
                    for panel in data['pattern']['panels'].values():
                        panel.pop('translation', None)
                        panel.pop('rotation', None)
                if name in samples:
                    (examples / (name.split('/')[1] + '.json')).write_text(
                        json.dumps(data, indent=2) + '\n', encoding='utf8', newline='\n')
                else:
                    fixtures[name] = data
    (root / 'tests/fixtures/garments.json').write_text(
        json.dumps(fixtures, separators=(',', ':')) + '\n', encoding='utf8', newline='\n')
    (examples / 'LICENSE').write_text('\n\n'.join(notices) + '\n', encoding='utf8', newline='\n')


if __name__ == '__main__':
    main()

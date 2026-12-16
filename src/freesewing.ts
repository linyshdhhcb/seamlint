import {
  edgeParts,
  lengthOf,
  measure,
  type Edge,
  type Parts,
  type Pattern,
  type Point,
  type Seam,
} from './core'

/** Exact contour signatures, including degenerate closing segments that affect indexing. */
const profiles = {
  aaron: ['MLLCCLCz', 'MLLCCLLCz'],
  teagan: ['MLCCCLCLz', 'MLCCCLCLz', 'MLLCCCCCLz'],
  sven: ['MLCCCCLCL', 'MLCCCCLCL', 'MLCCCCCLLz'],
  hugo: ['MLCCLCz', 'MLCCLCz', 'MCCCCLLLCCz'],
  penelope: ['MLLCCCCCCCCCC', 'MLLLLLLCCCCCCCCCC'],
} as const
type Design = keyof typeof profiles
const ids = ['A', 'B', 'C']
const names = ['front', 'back', 'sleeve']
function check(value: unknown): asserts value {
  if (!value) throw Error('Unsupported FreeSewing layout')
}
const number = '-?[0-9]{1,5}(?:[.][0-9]{1,8})?'
const pair = number + ',' + number
const contour = new RegExp(
  '^M ' + pair + '(?: L ' + pair + '| C ' + pair + ' ' + pair + ' ' + pair + ')+(?: z)?$',
)
const translate = /^translate\(\s*[-+.\deE]+[, ]+\s*[-+.\deE]+\s*\)$/
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const round = (n: number) => Math.round(n * 1e5) / 1e5

// Recover distance along the actual curve from a rendered notch. FreeSewing rounds SVG
// coordinates to 0.01 mm. Project onto short chords rather than snapping to path nodes.
function projection(parts: Parts, edge: Edge, target: Point) {
  let best = Infinity,
    offset = 0,
    total = 0
  for (const part of edgeParts(parts, edge)) {
    const d = part.details
    const steps = d[0] === 'C' ? 512 : 1
    const a = part.start,
      b = part.end
    let previous = edge.reverse ? b : a
    let chordLength = 0
    for (let i = 1; i <= steps; i++) {
      const t = edge.reverse ? 1 - i / steps : i / steps,
        u = 1 - t
      const next =
        d[0] === 'C'
          ? {
              x: u ** 3 * a.x + 3 * u * u * t * d[1] + 3 * u * t * t * d[3] + t ** 3 * b.x,
              y: u ** 3 * a.y + 3 * u * u * t * d[2] + 3 * u * t * t * d[4] + t ** 3 * b.y,
            }
          : edge.reverse
            ? a
            : b
      const x = next.x - previous.x,
        y = next.y - previous.y
      const length = Math.hypot(x, y)
      if (length) {
        const f = Math.min(
          1,
          Math.max(0, ((target.x - previous.x) * x + (target.y - previous.y) * y) / (length * length)),
        )
        const error = distance(target, { x: previous.x + x * f, y: previous.y + y * f })
        if (error < best) {
          best = error
          offset = total + chordLength + length * f
        }
        chordLength += length
      }
      previous = next
    }
    total += part.length
  }
  return { best, offset }
}

function rawPiece(group: Element, signature: string) {
  // Repack local coordinates. Translations change layout only. Scaling would change millimetres.
  for (let g: Element | null = group; g && g.localName !== 'svg'; g = g.parentNode as Element) {
    check(
      g.localName === 'g' &&
        !g.hasAttribute('style') &&
        (!g.hasAttribute('transform') || translate.test(g.getAttribute('transform')!)),
    )
  }
  const paths = Array.from(group.getElementsByTagName('path')).filter(
    (p) => p.getAttribute('class') === 'fabric',
  )
  check(
    paths.length === 1 &&
      paths[0].parentNode === group &&
      !paths[0].hasAttribute('transform') &&
      !paths[0].hasAttribute('style'),
  )
  const raw = paths[0].getAttribute('d') ?? ''
  check(raw.length < 2500 && raw.replace(/[^a-zA-Z]/g, '') === signature && contour.test(raw))
  const d = raw.replace(/ z$/, '') + ' Z'
  const parts = measure(d)
  check(parts.length === signature.replace('z', '').length)
  if (!signature.endsWith('z')) check(parts.at(-1)!.length < 0.02)
  const coords = Array.from(d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g), (m) => ({ x: +m[1], y: +m[2] }))
  const xs = coords.map((q) => q.x),
    ys = coords.map((q) => q.y)
  const left = Math.min(...xs),
    top = Math.min(...ys)
  const w = Math.max(...xs) - left,
    h = Math.max(...ys) - top
  check(w > 10 && h > 10 && w < 10000 && h < 10000)
  const uses = Array.from(group.getElementsByTagName('use'))
  function notch(edge: Edge, back = false) {
    const tag = back ? '#bnotch' : '#notch'
    const candidates = uses.filter((el) => el.getAttribute('xlink:href') === tag)
    check(candidates.length > 0 && candidates.length <= 8)
    const offsets = candidates
      .map((el) => {
        check(
          el.parentNode === group &&
            el.hasAttribute('x') &&
            el.hasAttribute('y') &&
            !el.hasAttribute('style'),
        )
        const x = Number(el.getAttribute('x')),
          y = Number(el.getAttribute('y'))
        const transform = el.getAttribute('transform')
        check(!transform || transform === `translate(${x}, ${y}) scale(1) translate(${-x}, ${-y})`)
        return projection(parts, edge, { x, y })
      })
      .filter((r) => r.best <= 0.25 && r.offset > 0.01 && r.offset < lengthOf(parts, edge) - 0.01)
    check(offsets.length === 1)
    return round(offsets[0].offset)
  }
  function place(x: number, y: number, mirror: boolean) {
    return d.replace(
      /(-?[\d.]+),(-?[\d.]+)/g,
      (_, a, b) => round(x + (mirror ? w - (+a - left) : +a - left)) + ',' + round(y + (+b - top)),
    )
  }
  return { w, h, parts, notch, place }
}
function edge(piece: string, start: number, count = 1, reverse = false): Edge {
  return { piece, start, count, reverse }
}
function match(name: string, a: Edge, b: Edge, x: number[] = [], y: number[] = []): Seam {
  return {
    name,
    a,
    b,
    ease: Array(x.length + 1).fill(0),
    ...(x.length ? { marks: [{ a: x, b: y }] } : {}),
  }
}

export function readFreeSewing(root: Element): Pattern {
  check(
    root.getAttribute('freesewing') === '4.10.2' && root.namespaceURI === 'http://www.w3.org/2000/svg',
  )
  const box = (root.getAttribute('viewBox') ?? '').split(' ')
  check(box.length === 4 && box[0] === '0' && box[1] === '0')
  const [, , w, h] = box
  check(
    root.getAttribute('width') === w + 'mm' &&
      root.getAttribute('height') === h + 'mm' &&
      Number.isFinite(Number(w)) &&
      Number.isFinite(Number(h)) &&
      Number(w) > 0 &&
      Number(h) > 0,
  )
  const groups = Array.from(root.getElementsByTagName('g'))
  const designs = (Object.keys(profiles) as Design[]).filter((n) =>
    groups.some((g) => g.getAttribute('id') === `fs-stack-${n}.front-part-${n}.front`),
  )
  check(designs.length === 1)
  const design = designs[0]
  const parts = profiles[design].map((signature, i) => {
    const name = design + '.' + names[i]
    const found = groups.filter((g) => g.getAttribute('id') === `fs-stack-${name}-part-${name}`)
    check(found.length === 1)
    return rawPiece(found[0], signature)
  })
  const [front, back, sleeve] = parts
  const skirt = design === 'penelope'
  const seams: Seam[] = []
  if (skirt) {
    // Leave the hem turn-up, back vent and waist darts out of the side seam.
    seams.push(match('Side seam', edge('A', 3, 2), edge('B', 7, 2)))
  } else {
    const side = design === 'aaron' ? 2 : 1
    seams.push(match('Side seam', edge('A', side), edge('B', side)))
    if (design !== 'hugo') {
      const shoulder = design === 'sven' ? 5 : 4
      seams.push(match('Shoulder', edge('A', shoulder), edge('B', shoulder)))
    }
    if (design === 'hugo') {
      seams.push(match('Sleeve seam', edge('C', 4), edge('C', 6, 1, true)))
      for (const rear of [false, true]) {
        // Both raglans start at the neckline. The extra shoulder marker is outside these edges.
        const body = edge(rear ? 'B' : 'A', 2, 2, true),
          cap = edge('C', rear ? 7 : 2, 2, rear)
        seams.push(
          match(
            rear ? 'Back raglan' : 'Front raglan',
            body,
            cap,
            [(rear ? back : front).notch(body, rear)],
            [sleeve.notch(cap, rear)],
          ),
        )
      }
    } else if (design !== 'aaron') {
      const start = design === 'teagan' ? 2 : 1
      seams.push(match('Sleeve seam', edge('C', start - 1), edge('C', start + 5, 1, true)))
      const arm = edge('A', 2, 4 - start),
        rear = edge('B', 2, 4 - start, true),
        cap = edge('C', start, 5)
      // The shoulder is not a vertex of the continuous sleeve cap. Walk front, then back.
      const frontLength = lengthOf(front.parts, arm)
      seams.push(
        match(
          'Sleeve cap',
          { ...arm, join: [rear] },
          cap,
          [front.notch(arm), round(frontLength + back.notch(rear, true))],
          [sleeve.notch(cap), sleeve.notch(cap, true)],
        ),
      )
    }
  }
  const beside = sleeve && sleeve.h > front.h * 0.7
  const bodyWidth = Math.ceil(front.w + back.w + 140)
  const width = beside ? Math.ceil(bodyWidth + sleeve.w + 45) : bodyWidth
  const topHeight = Math.max(front.h, back.h)
  const paths: Pattern['paths'] = {}
  const pieces = parts.map(({ w, h, place }, i) => {
    const x = i === 0 ? 24 : i === 1 ? bodyWidth - 24 - w : beside ? bodyWidth + 20 : (width - w) / 2
    const y = i === 2 && !beside ? topHeight + 85 : 30
    check(x > 0)
    paths[ids[i]] = [place(x, y, i === 1)]
    return {
      id: ids[i],
      name: (skirt ? ['Skirt front', 'Skirt back'] : ['Front bodice', 'Back bodice', 'Sleeve'])[i],
      note: '',
      label: { x: x + w * 0.5, y: y + h * (i === 2 ? 0.58 : 0.59) },
    }
  })
  return {
    source: 'FreeSewing · ' + design[0].toUpperCase() + design.slice(1),
    width,
    height: Math.ceil(
      beside ? Math.max(topHeight, sleeve.h) + 60 : topHeight + (sleeve ? sleeve.h + 116 : 60),
    ),
    pieces,
    paths,
    seams,
    sizes: ['Custom'],
  }
}

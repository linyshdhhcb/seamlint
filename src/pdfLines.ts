// PDF.js 6.5 constructPath uses packed DrawOPS (move, line, cubic, quadratic, close).
// Transform control points into physical millimetres before measuring any curves.
type Point = [number, number]
type Box = [number, number, number, number]
export type Line = { id: number; layer: string; d: string; length: number; start: Point; end: Point }
type Segment = { points: Point[]; length: number }
type Matrix = ArrayLike<number>
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
function arc(points: Point[], budget: { left: number }, tolerance = 0.002, depth = 0): number {
  if (--budget.left < 0) throw Error('Complex PDF')
  const [a, b, c, d] = points
  if (!c) return distance(a, b)
  const chord = distance(a, d ?? c)
  const polygon = distance(a, b) + distance(b, c) + (d ? distance(c, d) : 0)
  if (polygon - chord < tolerance || depth === 16) return (chord + polygon) / 2
  const ab = mid(a, b),
    bc = mid(b, c),
    abc = mid(ab, bc)
  const cd = d && mid(c, d),
    bcd = d && mid(bc, cd),
    m = d && mid(abc, bcd)
  return (
    arc(d ? [a, ab, abc, m] : [a, ab, abc], budget, tolerance / 2, depth + 1) +
    arc(d ? [m, bcd, cd, d] : [abc, bc, c], budget, tolerance / 2, depth + 1)
  )
}
function corner(a: Segment, b: Segment) {
  const p = b.points[0]
  const u = a.points
    .slice(0, -1)
    .reverse()
    .find((q) => distance(q, p) > 0.001)
  const v = b.points.slice(1).find((q) => distance(q, p) > 0.001)
  if (!u || !v) return false
  return (
    (p[0] - u[0]) * (v[0] - p[0]) + (p[1] - u[1]) * (v[1] - p[1]) <
    Math.cos(Math.PI / 5) * distance(p, u) * distance(p, v)
  )
}
function at(m: Matrix, x: number, y: number): Point {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}
function intersect(box: Box, m: Matrix, rect: Matrix): Box {
  const pts = [
    at(m, rect[0], rect[1]),
    at(m, rect[2], rect[3]),
    at(m, rect[0], rect[3]),
    at(m, rect[2], rect[1]),
  ]
  const x = pts.map((p) => p[0]),
    y = pts.map((p) => p[1])
  return [
    Math.max(box[0], Math.min(...x)),
    Math.max(box[1], Math.min(...y)),
    Math.min(box[2], Math.max(...x)),
    Math.min(box[3], Math.max(...y)),
  ]
}
export function extractLines(
  pdf: typeof import('pdfjs-dist'),
  list: { fnArray: number[]; argsArray: unknown[][] },
  viewport: { transform: number[]; width: number; height: number },
) {
  const { OPS, Util } = pdf
  const { fnArray, argsArray } = list
  const lines: Line[] = []
  let matrix = viewport.transform,
    box: Box = [0, 0, viewport.width, viewport.height]
  const stack: { matrix: number[]; box: Box }[] = []
  const layers: string[] = []
  let clipped = 0,
    clipping = false
  const budget = { left: 800000 }
  function emit(parts: Segment[]) {
    if (!parts.length) return
    const start = parts[0].points[0],
      end = parts.at(-1)!.points.at(-1)!
    const length = parts.reduce((n, s) => n + s.length, 0)
    if (length < 12) return
    // A clipped path in a tiled printout can extend far beyond the visible page.
    if (
      parts.some((s) =>
        s.points.some(
          ([x, y]) => x < box[0] - 0.05 || y < box[1] - 0.05 || x > box[2] + 0.05 || y > box[3] + 0.05,
        ),
      )
    ) {
      clipped++
      return
    }
    if (
      parts.length === 1 &&
      parts[0].points.length === 2 &&
      [0, 1].some(
        (k) => Math.abs(start[k] - end[k]) < 0.01 && (start[k] < 0.2 || start[k] > box[k + 2] - 0.2),
      )
    )
      return
    const d =
      'M' +
      start.join(' ') +
      parts
        .map(({ points: p }) => ['', '', 'L', 'Q', 'C'][p.length] + p.slice(1).flat().join(' '))
        .join('')
    lines.push({ id: lines.length, layer: layers.at(-1) ?? '', length, d, start, end })
    if (lines.length > 2000) throw Error('Too many lines')
  }
  function split(segments: Segment[]) {
    if (!segments.length) return
    const first = segments[0],
      last = segments.at(-1)!
    if (distance(first.points[0], last.points.at(-1)!) < 0.01 && !corner(last, first)) {
      const i = segments.findIndex((s, i) => i > 0 && corner(segments[i - 1], s))
      if (i > 0) segments = segments.slice(i).concat(segments.slice(0, i))
    }
    let start = 0
    for (let i = 1; i < segments.length; i++)
      if (corner(segments[i - 1], segments[i])) {
        emit(segments.slice(start, i))
        start = i
      }
    emit(segments.slice(start))
  }
  function parse(data: Matrix, close: boolean) {
    let pos = 0,
      segments: Segment[] = []
    const point = () => {
      const p = at(matrix, data[pos++], data[pos++])
      if (!p.every((n) => Number.isFinite(n) && Math.abs(n) < 1e6)) throw Error('Invalid PDF coordinate')
      return p
    }
    let start: Point = [0, 0],
      current = start
    function add(...rest: Point[]) {
      const points = [current, ...rest]
      const length = arc(points, budget)
      if (length > 0.0001) segments.push({ points, length })
      current = rest.at(-1)!
    }
    while (pos < data.length) {
      switch (data[pos++]) {
        case 0:
          split(segments)
          segments = []
          current = start = point()
          break
        case 1:
          add(point())
          break
        case 2:
          add(point(), point(), point())
          break
        case 3:
          add(point(), point())
          break
        case 4:
          add(start)
          break
        default:
          throw Error('Unknown path command')
      }
    }
    if (close) add(start)
    split(segments)
  }
  if (fnArray.length > 500000) throw Error('Complex PDF')
  const strokes: number[] = [
    OPS.stroke,
    OPS.closeStroke,
    OPS.fillStroke,
    OPS.eoFillStroke,
    OPS.closeFillStroke,
    OPS.closeEOFillStroke,
  ]
  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i],
      args = argsArray[i] as any[]
    switch (op) {
      case OPS.save:
      case OPS.paintFormXObjectBegin:
        stack.push({ matrix, box })
        if (op === OPS.paintFormXObjectBegin) {
          if (args[0]) matrix = Util.transform(matrix, args[0])
          if (args[1]) box = intersect(box, matrix, args[1])
        }
        break
      case OPS.restore:
      case OPS.paintFormXObjectEnd: {
        const saved = stack.pop()
        if (saved) ({ matrix, box } = saved)
        break
      }
      case OPS.transform:
        matrix = Util.transform(matrix, args)
        break
      case OPS.beginMarkedContent:
      case OPS.beginMarkedContentProps:
        layers.push(args?.[1]?.type === 'OCG' ? args[1].id : (layers.at(-1) ?? ''))
        break
      case OPS.endMarkedContent:
        layers.pop()
        break
      case OPS.clip:
      case OPS.eoClip:
        clipping = true
        break
      case OPS.constructPath: {
        const [paint, packed, bounds] = args
        if (strokes.includes(paint) && packed?.[0])
          parse(packed[0], [OPS.closeStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(paint))
        if (clipping && bounds) box = intersect(box, matrix, bounds)
        clipping = false
        break
      }
    }
  }
  return { lines, clipped }
}

// A conservative suggestion for straight side seams with a visible parallel allowance.
// Independently locate each inset edge. Never rank pairs by the smallest measured error.
export function suggestSides(lines: Line[]) {
  const long = lines.filter((l) => l.length >= 180 && distance(l.start, l.end) > 0.999 * l.length)
  if (long.length > 100) return
  const found: { line: Line; normal: Point; allowance: number }[] = []
  for (const l of long) {
    const [x, y] = l.start
    const dx = (l.end[0] - x) / l.length,
      dy = (l.end[1] - y) / l.length
    const offset = ([u, v]: Point) => dx * (v - y) - dy * (u - x)
    const along = ([u, v]: Point) => dx * (u - x) + dy * (v - y)
    for (const outer of long) {
      if (outer.layer !== l.layer || outer.length <= l.length + 1) continue
      const a = offset(outer.start),
        b = offset(outer.end)
      if (Math.abs(a - b) > 1 || Math.abs(a) < 4 || Math.abs(a) > 25) continue
      const ends = [along(outer.start), along(outer.end)]
      if (Math.min(...ends) > 1 || Math.max(...ends) < l.length - 1) continue
      found.push({
        line: l,
        normal: [-dy * Math.sign(a), dx * Math.sign(a)],
        allowance: Math.abs((a + b) / 2),
      })
    }
  }
  const pairs: Line[][] = []
  for (const [i, a] of found.entries())
    for (const b of found.slice(i + 1)) {
      if (a.line.layer !== b.line.layer || Math.abs(a.allowance - b.allowance) > 1) continue
      if (a.normal[0] * b.normal[0] + a.normal[1] * b.normal[1] > -0.98) continue
      const from = mid(a.line.start, a.line.end),
        to = mid(b.line.start, b.line.end)
      // The two outer edges must fit in the gap, even on tightly nested large sizes.
      const gap = (to[0] - from[0]) * a.normal[0] + (to[1] - from[1]) * a.normal[1]
      if (gap <= a.allowance + b.allowance) continue
      if (Math.abs(a.line.length - b.line.length) > 0.15 * Math.max(a.line.length, b.line.length))
        continue
      pairs.push([a.line, b.line])
      if (pairs.length > 1) return
    }
  return pairs.length === 1 ? pairs[0] : undefined
}

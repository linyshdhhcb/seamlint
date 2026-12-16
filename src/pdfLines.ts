// PDF.js 6.5 constructPath uses packed DrawOPS (move, line, cubic, quadratic, close).
// Transform control points into physical millimetres before measuring any curves.
export type Point = [number, number]
export type Box = [number, number, number, number]
export type Line = {
  id: number
  layer: string
  d: string
  length: number
  start: Point
  end: Point
  outline?: number
  before?: number
  after?: number
  dart?: { length: number; d: string; ids: number[]; legs: number[] }
}
export type Segment = { points: Point[]; length: number }
export type Contour = { segments: Segment[]; box: Box; layer: string }
export type ImagePlacement = { id: string; w: number; h: number; box: Box; origin: Point; size: Point }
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
// In assembly mode a bounding box alone cannot establish coverage inside
// a mask with holes. Accept a single axis-aligned rectangular clipping path.
function rectangular(m: Matrix, data?: Matrix) {
  if (!data || data[0] !== 0) return false
  const vertices: Point[] = []
  for (let i = 0; i < data.length;) {
    const op = data[i++]
    if (op === 4 && i === data.length) break
    if (op !== (vertices.length ? 1 : 0) || vertices.length >= 5) return false
    vertices.push(at(m, data[i++], data[i++]))
  }
  if (vertices.length === 5) {
    if (distance(vertices[0], vertices[4]) > 0.001) return false
    vertices.pop()
  }
  if (vertices.length !== 4) return false
  const horizontal = Math.abs(vertices[0][1] - vertices[1][1]) < 0.001
  return vertices.every((p, i) => {
    const q = vertices[(i + 1) % 4]
    const axis = horizontal === (i % 2 === 0) ? 1 : 0
    return Math.abs(p[axis] - q[axis]) < 0.001 && distance(p, q) > 0.001
  })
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
export function pathData(parts: Segment[]) {
  return (
    'M' +
    parts[0].points[0].join(' ') +
    parts
      .map(({ points: p }) => ['', '', 'L', 'Q', 'C'][p.length] + p.slice(1).flat().join(' '))
      .join('')
  )
}
export function seamRuns(segments: Segment[], emit: (run: Segment[]) => void) {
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
// Link a narrow V only inside the same drawn contour. Keep original line IDs
// and lengths available for a user who needs to stop at a slit.
export function markedRuns(segments: Segment[], lines: Line[], emit: (run: Segment[]) => void) {
  let last: Line | undefined
  let arms: Segment[] = []
  let tail: Segment | undefined
  seamRuns(segments, (run) => {
    const n = lines.length
    emit(run)
    if (lines.length === n) {
      if (last && arms.length < 3) arms.push(...run.slice(0, 3))
      return
    }
    const line = lines[n]
    if (last && tail && arms.length === 2 && arms.every((s) => s.points.length === 2)) {
      const a = last.end,
        b = line.start,
        tip = arms[0].points[1]
      const gap = distance(a, b),
        depth = distance(mid(a, b), tip)
      const aligned = (p: Point, q: Point) =>
        (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) > 0.94 * distance(p, q) * gap
      if (
        gap >= 0.5 &&
        gap <= 4 &&
        depth >= 2 &&
        depth <= 11 &&
        depth > gap &&
        Math.abs(arms[0].length - arms[1].length) < gap * 0.25 &&
        aligned(tail.points.at(-2)!, a) &&
        aligned(b, run[0].points[1])
      ) {
        last.after = line.id
        line.before = last.id
      }
    }
    last = line
    tail = run.at(-1)
    arms = []
  })
}
// A narrow straight-sided dart can make the side edge look like two unrelated
// runs. Locate both legs by their exact attachment to the SAME contour.
export function detectDarts(lines: Line[], runs: Map<Line, Segment[]>, contour: Map<Line, number>) {
  const endpoints = new Map<string, Line[]>()
  const key = (layer: string, p: Point) => [layer, Math.floor(p[0]), Math.floor(p[1])].join('/')
  for (const line of lines) {
    const run = runs.get(line)!
    if (run.length !== 1 || run[0].points.length !== 2 || line.length < 30) continue
    for (const point of [line.start, line.end]) {
      const k = key(line.layer, point)
      if (!endpoints.has(k)) endpoints.set(k, [])
      endpoints.get(k)!.push(line)
    }
  }
  const near = (layer: string, p: Point) => {
    const found: Line[] = []
    for (const x of [-1, 0, 1])
      for (const y of [-1, 0, 1]) {
        const list = endpoints.get(key(layer, [p[0] + x, p[1] + y]))
        if (list && list.length < 12) found.push(...list)
      }
    return found.filter((l) => Math.min(distance(l.start, p), distance(l.end, p)) < 0.05)
  }
  const far = (l: Line, p: Point) => (distance(l.start, p) < 0.05 ? l.end : l.start)
  for (const line of lines) {
    const first = runs.get(line)!
    if (first.length !== 2 && first.length !== 4) continue
    const next = lines[line.id + 1]
    const split = first.length === 2
    if (
      split &&
      (!next ||
        contour.get(line) !== contour.get(next) ||
        runs.get(next)?.length !== 2 ||
        distance(line.end, next.start) > 0.01)
    )
      continue
    const edges = split ? [line, next] : [line]
    if (edges.some((l) => l.before !== undefined || l.after !== undefined || l.dart)) continue
    const parts = split ? [...first, ...runs.get(next)!] : first
    if (parts.some((s) => s.points.length !== 2)) continue
    const a = parts[0].points[1],
      b = parts[3].points[0],
      waist = distance(a, b)
    if (
      waist < 5 ||
      waist > 100 ||
      parts[0].length < 15 ||
      parts[3].length < 15 ||
      parts[1].length + parts[2].length > waist * 1.4
    )
      continue
    const u = near(line.layer, a),
      v = near(line.layer, b)
    if (u.length !== 1 || v.length !== 1 || u[0] === v[0]) continue
    const tip = far(u[0], a)
    if (
      distance(tip, far(v[0], b)) > 0.05 ||
      Math.abs(u[0].length - v[0].length) > 0.5 ||
      u[0].length < waist * 1.3
    )
      continue
    const dart = {
      length: parts[0].length + parts[3].length,
      d: pathData([parts[0]]) + pathData([parts[3]]),
      ids: edges.map((l) => l.id),
      legs: [u[0].id, v[0].id],
    }
    for (const edge of edges) edge.dart = dart
  }
}
export function extractLines(
  pdf: typeof import('pdfjs-dist'),
  list: { fnArray: number[]; argsArray: unknown[][] },
  viewport: { transform: number[]; width: number; height: number },
  capture?: (path: Contour) => void,
  image?: (placement: ImagePlacement) => void,
) {
  const { OPS, Util } = pdf
  const { fnArray, argsArray } = list
  const lines: Line[] = []
  const runs = new Map<Line, Segment[]>()
  const contour = new Map<Line, number>()
  let serial = 0
  let matrix = viewport.transform,
    box: Box = [0, 0, viewport.width, viewport.height]
  let usable = true
  const stack: { matrix: number[]; box: Box; usable: boolean }[] = []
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
    const d = pathData(parts)
    lines.push({ id: lines.length, layer: layers.at(-1) ?? '', length, d, start, end })
    runs.set(lines.at(-1)!, parts)
    contour.set(lines.at(-1)!, serial)
    if (lines.length > 2000) throw Error('Too many lines')
  }
  function split(segments: Segment[]) {
    if (!segments.length) return
    serial++
    if (capture) capture({ segments, box, layer: layers.at(-1) ?? '' })
    else markedRuns(segments, lines, emit)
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
        stack.push({ matrix, box, usable })
        if (op === OPS.paintFormXObjectBegin) {
          if (args[0]) matrix = Util.transform(matrix, args[0])
          if (args[1]) {
            if (
              (capture || image) &&
              Math.abs(matrix[0] * matrix[1]) + Math.abs(matrix[2] * matrix[3]) > 1e-8
            )
              usable = false
            box = intersect(box, matrix, args[1])
          }
        }
        break
      case OPS.restore:
      case OPS.paintFormXObjectEnd: {
        const saved = stack.pop()
        if (saved) ({ matrix, box, usable } = saved)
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
      case OPS.paintImageXObject:
      case OPS.paintImageMaskXObject: {
        if (
          !image ||
          !usable ||
          Math.abs(matrix[1]) + Math.abs(matrix[2]) > 0.001 ||
          matrix[0] <= 0 ||
          matrix[3] >= 0
        )
          break
        const [id, w, h] =
          op === OPS.paintImageXObject ? args : [args[0].data, args[0].width, args[0].height]
        if (typeof id === 'string' && w * h >= 100000)
          image({ id, w, h, box, origin: at(matrix, 0, 1), size: [matrix[0], -matrix[3]] })
        break
      }
      case OPS.constructPath: {
        const [paint, packed, bounds] = args
        if (usable && strokes.includes(paint) && packed?.[0])
          parse(packed[0], [OPS.closeStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(paint))
        if (clipping && (capture || image) && (!bounds || !rectangular(matrix, packed?.[0])))
          usable = false
        if (clipping && bounds) box = intersect(box, matrix, bounds)
        clipping = false
        break
      }
    }
  }
  if (!capture) detectDarts(lines, runs, contour)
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
      // When complete outlines identify distinct pieces, the pattern may have
      // been laid out with the two seam allowances pointing away from each other.
      const known = a.line.outline !== undefined && b.line.outline !== undefined
      if (known && a.line.outline === b.line.outline) continue
      if ((known ? Math.abs(gap) : gap) <= a.allowance + b.allowance) continue
      if (Math.abs(a.line.length - b.line.length) > 0.15 * Math.max(a.line.length, b.line.length))
        continue
      pairs.push([a.line, b.line])
      if (pairs.length > 1) return
    }
  return pairs.length === 1 ? pairs[0] : undefined
}

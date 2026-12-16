import { inspect, route, measure, type Edge, type Pattern, type Seam } from './core'

type XY = [number, number]
type Curve = XY | { type: string; params: unknown[] }
type Panel = { vertices: XY[]; edges: { endpoints: XY; curvature?: Curve }[] }
type Ref = { panel: string; edge: number; range?: XY }
type Boundary = { panel: string; side: string; edge?: string; range: XY }
type Template = {
  version: number
  panels: {
    id: string
    pattern: { width: number; height: number }
    polygon?: { points: XY[]; edges: string[]; curves?: Record<string, XY[]>; holes?: unknown[] }
  }[]
  seams: {
    id: string
    a: Boundary
    b: Boundary
    a_tail?: Boundary[]
    b_tail?: Boundary[]
    reverse_b: boolean
    notches: XY[]
    allow_ease: boolean
  }[]
}
type Link = { a: Ref[]; b: Ref[]; name?: string; reverse?: boolean; marks?: XY[]; allowEase?: boolean }
type Draft = {
  panels: Map<string, Panel>
  links: Link[]
  scale: number
  relative: boolean
  source: string
  down: boolean
}

function check(value: unknown): asserts value {
  if (!value) throw Error('Unsupported garment geometry')
}
const label = (s: string) =>
  typeof s === 'string' && s.trim() && s.length <= 60 && !/[\x00-\x1f]/.test(s)
const finite = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e6
const pair = (v: unknown): v is XY => Array.isArray(v) && v.length === 2 && v.every(finite)
const list = (v: unknown, min: number, max: number) =>
  Array.isArray(v) && v.length >= min && v.length <= max

function garment(data: {
  properties: { units_in_meter: number; curvature_coords: string }
  pattern: { panels: Record<string, Panel>; stitches: Ref[][] }
}): Draft {
  const { units_in_meter: units, curvature_coords: frame } = data.properties
  const { panels, stitches } = data.pattern
  check(finite(units) && units > 0 && (frame === 'relative' || frame === 'absolute'))
  check(panels && typeof panels === 'object' && !Array.isArray(panels) && list(stitches, 1, 128))
  const links = stitches.map((s) => {
    check(list(s, 2, 2))
    check(s[0].range === undefined && s[1].range === undefined)
    return { a: [s[0]], b: [s[1]] }
  })
  return {
    panels: new Map(Object.entries(panels)),
    links,
    scale: 1000 / units,
    relative: frame === 'relative',
    source: 'Garment JSON',
    down: false,
  }
}

// FoldCraft material coordinates are metres with v down. Registration fractions
// refer to sewn arclength after reversing B, independently of the simulation mesh.
function foldcraft(data: Template): Draft {
  check(
    (data.version === 1 || data.version === 2) && list(data.panels, 1, 32) && list(data.seams, 1, 128),
  )
  const panels = new Map<string, Panel>()
  const names = new Map<string, string[]>()
  const sides = ['top', 'right', 'bottom', 'left']
  for (const { id, polygon, pattern } of data.panels) {
    check(!panels.has(id))
    const { width: w, height: h } = pattern
    check(finite(w) && finite(h) && w > 0 && h > 0)
    const vertices: XY[] = polygon
      ? polygon.points
      : [
          [0, 0],
          [w, 0],
          [w, h],
          [0, h],
        ]
    const ids = polygon ? polygon.edges : sides
    check(!polygon || data.version === 2)
    check(
      list(vertices, 3, 128) &&
        list(ids, vertices.length, vertices.length) &&
        ids.every(label) &&
        new Set(ids).size === ids.length,
    )
    check(polygon?.holes === undefined || list(polygon.holes, 0, 0))
    check(
      vertices.every((v) => pair(v) && v[0] >= 0 && v[1] >= 0 && v[0] <= w + 1e-9 && v[1] <= h + 1e-9),
    )
    const curves = polygon?.curves ?? {}
    check(
      typeof curves === 'object' &&
        !Array.isArray(curves) &&
        Object.keys(curves).every((k) => ids.includes(k)),
    )
    const edges: Panel['edges'] = ids.map((k, i) => {
      const endpoints: XY = [i, (i + 1) % ids.length]
      return Object.hasOwn(curves, k)
        ? { endpoints, curvature: { type: 'cubic', params: curves[k] } }
        : { endpoints }
    })
    panels.set(id, { vertices, edges })
    names.set(id, ids)
  }
  function ref(b: Boundary) {
    const ids = names.get(b.panel)
    check(ids && pair(b.range) && b.range[0] >= 0 && b.range[1] <= 1 && b.range[1] - b.range[0] >= 1e-9)
    const name = ids === sides ? b.side : b.edge
    check(name && (ids !== sides || b.edge === undefined))
    return { panel: b.panel, edge: ids.indexOf(name), range: b.range }
  }
  check(new Set(data.seams.map((s) => s.id)).size === data.seams.length)
  const links = data.seams.map((s) => {
    check(
      label(s.id) &&
        (s.a_tail === undefined || list(s.a_tail, 0, 7)) &&
        (s.b_tail === undefined || list(s.b_tail, 0, 7)) &&
        typeof s.reverse_b === 'boolean' &&
        typeof s.allow_ease === 'boolean',
    )
    check(list(s.notches, 0, 63) && s.notches.every(pair))
    return {
      a: [s.a, ...(s.a_tail ?? [])].map(ref),
      b: [s.b, ...(s.b_tail ?? [])].map(ref),
      name: s.id,
      reverse: s.reverse_b,
      marks: s.notches,
      allowEase: s.allow_ease,
    }
  })
  return { panels, links, scale: 1000, relative: false, source: 'FoldCraft JSON', down: true }
}

// Split circular arcs into cubics of at most 30 degrees. Keep the whole span
// attached to the original edge index even when a later edge is stitched.
function arc(a: XY, b: XY, params: unknown[], scale: number): XY[][] {
  const [radius, large, right] = params
  check(
    params.length === 3 &&
      finite(radius) &&
      radius > 0 &&
      (large === 0 || large === 1) &&
      (right === 0 || right === 1),
  )
  const r = radius * scale,
    dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = Math.hypot(dx, dy)
  check(d <= 2 * r + 1e-7 && r <= 10000)
  const sign = right ? -1 : 1
  const h = (sign * (large ? -1 : 1) * Math.sqrt(Math.max(0, r * r - (d * d) / 4))) / d
  const x = a[0] + dx / 2 - h * dy,
    y = a[1] + dy / 2 + h * dx
  const start = Math.atan2(a[1] - y, a[0] - x)
  const minor = 2 * Math.asin(Math.min(1, d / (2 * r)))
  const angle = sign * (large ? 2 * Math.PI - minor : minor)
  const count = Math.ceil(Math.abs(angle) / (Math.PI / 6)),
    step = angle / count,
    k = (4 / 3) * Math.tan(step / 4)
  function at(t: number, offset: number): XY {
    return [x + r * (Math.cos(t) - offset * Math.sin(t)), y + r * (Math.sin(t) + offset * Math.cos(t))]
  }
  return Array.from({ length: count }, (_, i) => {
    const t = start + i * step
    return [at(t, k), at(t + step, -k), i === count - 1 ? b : at(t + step, 0)]
  })
}

function outline({ vertices, edges }: Panel, draft: Draft) {
  check(list(vertices, 3, 128) && vertices.every(pair) && list(edges, 3, 128))
  const { scale, down } = draft
  const convert = ([x, y]: XY): XY => [x * scale, (down ? y : -y) * scale]
  const commands: XY[][] = []
  const refs = edges.map(({ endpoints, curvature }, i) => {
    check(
      pair(endpoints) && endpoints.every((j) => Number.isInteger(j) && j >= 0 && j < vertices.length),
    )
    const [from, to] = endpoints
    check(edges[(i + 1) % edges.length].endpoints[0] === to)
    const a = convert(vertices[from]),
      b = convert(vertices[to])
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    check(Math.hypot(dx, dy) > 0.0001)
    const start = commands.length
    if (curvature === undefined) commands.push([b])
    else {
      const { type, params } = Array.isArray(curvature)
        ? { type: 'quadratic', params: [curvature] }
        : curvature
      check(Array.isArray(params))
      if (type === 'circle') commands.push(...arc(a, b, params, scale))
      else {
        check((type === 'quadratic' && params.length === 1) || (type === 'cubic' && params.length === 2))
        const controls = params.map((v) => {
          check(pair(v))
          if (!draft.relative) return convert(v)
          // Reflect the edge-local perpendicular together with the y-up pattern.
          const [u, w] = v
          return [a[0] + u * dx + w * dy, a[1] + u * dy - w * dx] as XY
        })
        commands.push([...controls, b])
      }
    }
    return { start, count: commands.length - start }
  })
  check(commands.length <= 255)
  const all = commands.flat(),
    xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys),
    width = Math.max(...xs) - x,
    height = Math.max(...ys) - y
  check(width > 0 && width <= 10000 && height > 0 && height <= 10000)
  return {
    refs,
    width,
    height,
    path(left: number, top: number) {
      const fmt = ([u, v]: XY) =>
        Number((u - x + left).toFixed(8)) + ',' + Number((v - y + top).toFixed(8))
      const d =
        'M' +
        fmt(all.at(-1)!) +
        commands.map((c) => ' LQC'[c.length] + c.map(fmt).join(' ')).join('') +
        'Z'
      check(d.length <= 12000)
      return d
    },
  }
}

export function readGarment(source: string): Pattern {
  const data = JSON.parse(source)
  const draft = data.format === 'marvelous-cloth-template' ? foldcraft(data) : garment(data)
  const { panels, links } = draft
  check(panels.size > 0 && panels.size <= 32)
  const shapes = Array.from(panels, ([name, panel], i) => {
    check(label(name))
    const id = i < 26 ? String.fromCharCode(65 + i) : 'P' + (i + 1)
    return { name, id, ...outline(panel, draft) }
  })
  const p: Pattern = {
    source: draft.source,
    width: 0,
    height: 0,
    pieces: [],
    seams: [],
    sizes: ['Custom'],
    paths: {},
  }
  const columns = Math.ceil(Math.sqrt(shapes.length * 1.5))
  let y = 40
  for (let i = 0; i < shapes.length; i += columns) {
    const row = shapes.slice(i, i + columns)
    let x = 40
    for (const s of row) {
      p.paths[s.id] = [s.path(x, y)]
      p.pieces.push({
        name: s.name,
        id: s.id,
        label: { x: x + s.width / 2, y: y + s.height / 2 },
        note: '',
      })
      x += s.width + 60
    }
    p.width = Math.max(p.width, Math.ceil(x - 20))
    y += Math.max(...row.map((s) => s.height)) + 60
  }
  p.height = Math.ceil(y - 20)
  check(p.width <= 90000 && p.height <= 90000)
  const used = new Map<string, XY[]>()
  function span({ panel, edge, range = [0, 1] }: Ref): Edge {
    const s = shapes.find((v) => v.name === panel)
    check(s && Number.isInteger(edge) && s.refs[edge])
    const key = s.id + '/' + edge
    const taken = used.get(key) ?? []
    check(taken.every(([lo, hi]) => hi <= range[0] || lo >= range[1]))
    used.set(key, [...taken, range])
    const result: Edge = { piece: s.id, ...s.refs[edge] }
    if (range[0] !== 0 || range[1] !== 1) result.range = range
    return result
  }
  function chain(refs: Ref[], reverse = false): Edge {
    const parts = refs.map(span)
    if (reverse) for (const part of parts.reverse()) part.reverse = true
    const [head, ...tail] = parts
    if (tail.length) head.join = tail
    return head
  }
  p.seams = links.map((link) => {
    const a = chain(link.a),
      b = chain(link.b, link.reverse)
    const name =
      link.name ?? a.piece + '[' + link.a[0].edge + '] ↔ ' + b.piece + '[' + link.b[0].edge + ']'
    const marks = link.marks ?? []
    const seam: Seam = { a, b, name, ease: Array(marks.length + 1).fill(0) }
    if (link.allowEase) seam.allowEase = true
    if (marks.length) {
      const length = (e: Edge) => route(e, (id) => measure(p.paths[id][0])).total
      const l = length(a),
        r = length(b)
      seam.marks = [{ a: marks.map((m) => m[0] * l), b: marks.map((m) => m[1] * r) }]
    }
    return seam
  })
  inspect(p)
  return p
}

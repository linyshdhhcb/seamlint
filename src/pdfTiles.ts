import { pathData, markedRuns, type Contour, type Box, type Point, type Line } from './pdfLines'

export type Tile = {
  index: number
  width: number
  height: number
  labels: string[]
  contours: Contour[]
}
type Position = { tile: Tile; x: number; y: number }
type Copy = { tile: Tile; path: Contour; origin: Point }
type Link = { a: Tile; b: Tile; axis: 0 | 1; step: number }
type Placed = { x: number; y: number; copy: Copy; boxes: Box[]; pages: number[] }
export type Outline = { layer: string; d: string; pages: number[]; perimeter: number }
export type Assembly = {
  width: number
  height: number
  lines: Line[]
  outlines: Outline[]
  incomplete: number
  cells: { index: number; x: number; y: number; width?: number; height?: number }[]
  raster?: HTMLCanvasElement
  pitch: Point
}
const tolerance = 0.08 // millimetres, for rounding of transformed control points
const near = (a: number, b: number) => Math.abs(a - b) <= tolerance
const inside = ([x, y]: Point, b: Box) =>
  x >= b[0] - tolerance && x <= b[2] + tolerance && y >= b[1] - tolerance && y <= b[3] + tolerance

export function isOutline(c: Contour, w: number, h: number) {
  const s = c.segments
  if (s.length < 2) return false
  const a = s[0].points[0],
    b = s.at(-1)!.points.at(-1)!
  if (!near(a[0], b[0]) || !near(a[1], b[1])) return false
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const seg of s)
    for (const [x, y] of seg.points) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  const width = right - left,
    height = bottom - top
  if (Math.min(width, height) < 10 || Math.max(width, height) < 40) return false
  // A repeated paper border is not an alignment landmark.
  if (
    s.length === 4 &&
    s.every((seg) => seg.points.length === 2) &&
    width >= w - 15 &&
    width <= w + 1 &&
    height >= h - 15 &&
    height <= h + 1
  )
    return false
  return right > 0 && left < w && bottom > 0 && top < h
}

// Compare every control point, in order, relative to the subpath's first point.
// Matching lengths alone would collapse different shapes or adjacent grades.
function sameShape(a: Copy, b: Copy) {
  const dx = b.origin[0] - a.origin[0],
    dy = b.origin[1] - a.origin[1]
  return a.path.segments.every((s, i) => {
    const other = b.path.segments[i].points
    return (
      other.length === s.points.length &&
      s.points.every(([x, y], j) => near(x + dx, other[j][0]) && near(y + dy, other[j][1]))
    )
  })
}
function collect(tiles: Tile[]) {
  const bins = new Map<string, Copy[][]>()
  let comparisons = 0
  for (const tile of tiles)
    for (const path of tile.contours) {
      if (!isOutline(path, tile.width, tile.height)) continue
      const key = path.layer + '/' + path.segments.length
      const bin = bins.get(key) ?? []
      const copy = { tile, path, origin: path.segments[0].points[0] }
      const group = bin.find((group) => {
        if (++comparisons > 500000) throw Error('Too many PDF outlines')
        return sameShape(group[0], copy)
      })
      if (group) group.push(copy)
      else bin.push([copy])
      bins.set(key, bin)
    }
  return [...bins.values()].flat()
}

function neighbours(groups: Copy[][]) {
  const links: Link[] = []
  for (const group of groups) {
    const unique = new Set(group.map((c) => c.tile.index))
    if (unique.size !== group.length) continue
    for (let i = 0; i < group.length; i++) {
      const a = group[i]
      for (let j = i + 1; j < group.length; j++) {
        const b = group[j]
        if (!near(a.tile.width, b.tile.width) || !near(a.tile.height, b.tile.height)) continue
        const dx = a.origin[0] - b.origin[0],
          dy = a.origin[1] - b.origin[1]
        const axis = near(dy, 0) ? 0 : near(dx, 0) ? 1 : null
        if (axis === null) continue
        const step = axis === 0 ? dx : dy,
          span = axis === 0 ? a.tile.width : a.tile.height
        if (Math.abs(step) < span * 0.65 || Math.abs(step) > span + tolerance) continue
        const points = a.path.segments.flatMap((s) => s.points)
        // Reject two independent copies on separate sheets.
        if (
          points.every((p) => inside(p, a.path.box)) ||
          b.path.segments.every((s) => s.points.every((p) => inside(p, b.path.box)))
        )
          continue
        links.push({ a: a.tile, b: b.tile, axis, step })
        if (links.length > 30000) throw Error('Too many tile links')
      }
    }
  }
  return links
}

function label(tile: Tile): Point | undefined {
  if (tile.labels.length !== 1) return
  const match = /^Page\s*(\d{1,2})([A-Z])$/i.exec(tile.labels[0])
  if (match) return [match[2].toUpperCase().charCodeAt(0) - 65, Number(match[1]) - 1]
}
function locate(tiles: Tile[], links: Link[]) {
  if (!links.length) return
  const pitch: Point = [links[0].a.width, links[0].a.height]
  for (const axis of [0, 1] as const) {
    const steps = links
      .filter((l) => l.axis === axis)
      .map((l) => Math.abs(l.step))
      .sort((a, b) => a - b)
    if (steps.length) {
      pitch[axis] = steps[Math.floor(steps.length / 2)]
      if (steps.some((d) => !near(d, pitch[axis]))) return
    }
  }
  const coords = new Map<Tile, Point>()
  const labelled = tiles.filter((t) => label(t))
  if (labelled.length >= 2 && links.every((l) => label(l.a) && label(l.b))) {
    for (const tile of labelled) coords.set(tile, label(tile)!)
    // An axis without geometric evidence cannot be inferred just from page numbers.
    for (const axis of [0, 1] as const)
      if (
        new Set([...coords.values()].map((p) => p[axis])).size > 1 &&
        !links.some((l) => l.axis === axis)
      )
        return
  } else {
    // No usable page numbers: solve translations along the connected graph.
    coords.set(links[0].a, [0, 0])
    let changed = true
    while (changed) {
      changed = false
      for (const { a, b, axis, step } of links) {
        if (coords.has(a) === coords.has(b)) continue
        const from = coords.has(a) ? a : b
        const pos: Point = [...coords.get(from)!]
        pos[axis] += (from === a ? 1 : -1) * Math.sign(step)
        coords.set(from === a ? b : a, pos)
        changed = true
      }
    }
  }
  for (const { a, b, axis, step } of links) {
    const p = coords.get(a),
      q = coords.get(b)
    if (!p || !q || q[axis] - p[axis] !== Math.sign(step) || q[1 - axis] !== p[1 - axis]) return
  }
  if (new Set([...coords.values()].map((p) => p.join(','))).size !== coords.size) return
  const left = Math.min(...[...coords.values()].map((p) => p[0])),
    top = Math.min(...[...coords.values()].map((p) => p[1]))
  const positions: Position[] = []
  for (const [tile, [x, y]] of coords) {
    if (!near(tile.width, links[0].a.width) || !near(tile.height, links[0].a.height)) return
    positions.push({ tile, x: (x - left) * pitch[0], y: (y - top) * pitch[1] })
  }
  return { positions, pitch }
}

// A Bezier is inside the convex hull of its control points. Subdivide where
// the hull straddles tiles. Never use the hidden portion across a missing tile.
function covered(points: Point[], boxes: Box[], depth = 0): boolean {
  if (boxes.some((b) => points.every((p) => inside(p, b)))) return true
  if (
    depth >= 18 ||
    !boxes.some((b) => inside(points[0], b)) ||
    !boxes.some((b) => inside(points.at(-1)!, b))
  )
    return false
  const left = [points[0]],
    right = [points.at(-1)!]
  let row = points
  while (row.length > 1) {
    row = row.slice(1).map(([x, y], i): Point => [(x + row[i][0]) / 2, (y + row[i][1]) / 2])
    left.push(row[0])
    right.unshift(row.at(-1)!)
  }
  return covered(left, boxes, depth + 1) && covered(right, boxes, depth + 1)
}

export function assemble(tiles: Tile[]): Assembly | undefined {
  const groups = collect(tiles)
  const layout = locate(tiles, neighbours(groups))
  if (!layout) return
  const { positions, pitch } = layout
  const origins = new Map(positions.map((p) => [p.tile, p]))
  const lines: Line[] = [],
    outlines: Outline[] = []
  let incomplete = 0,
    restored = 0
  for (const group of groups) {
    const copies: Placed[] = []
    for (const copy of group) {
      const pos = origins.get(copy.tile)
      if (!pos) continue
      const x = pos.x + copy.origin[0],
        y = pos.y + copy.origin[1]
      let item = copies.find((c) => near(c.x, x) && near(c.y, y))
      if (!item) {
        item = { copy, x, y, boxes: [], pages: [] }
        copies.push(item)
      }
      const [l, t, r, b] = copy.path.box
      item.boxes.push([l + pos.x, t + pos.y, r + pos.x, b + pos.y])
      item.pages.push(copy.tile.index)
    }
    for (const { copy, boxes, pages } of copies) {
      const pos = origins.get(copy.tile)!
      const { layer } = copy.path
      const parts = copy.path.segments.map((s) => ({
        length: s.length,
        points: s.points.map(([x, y]): Point => [x + pos.x, y + pos.y]),
      }))
      if (!parts.every((s) => covered(s.points, boxes))) {
        incomplete++
        continue
      }
      if (
        pages.length > 1 &&
        !boxes.some((b) => parts.every((s) => s.points.every((p) => inside(p, b))))
      )
        restored++
      outlines.push({
        layer,
        d: pathData(parts),
        pages,
        perimeter: parts.reduce((sum, p) => sum + p.length, 0),
      })
      markedRuns(parts, lines, (run) => {
        const length = run.reduce((sum, p) => sum + p.length, 0)
        if (length < 12) return
        lines.push({
          id: lines.length,
          layer,
          d: pathData(run),
          length,
          outline: outlines.length - 1,
          start: run[0].points[0],
          end: run.at(-1)!.points.at(-1)!,
        })
      })
      if (lines.length > 4000) throw Error('Too many recovered lines')
    }
  }
  if (!restored || !lines.length) return
  const cells = positions.map(({ tile, x, y }) => ({ index: tile.index, x, y }))
  return {
    pitch,
    cells,
    lines,
    outlines,
    incomplete,
    width: Math.max(...positions.map((p) => p.x + p.tile.width)),
    height: Math.max(...positions.map((p) => p.y + p.tile.height)),
  }
}

import { suggestSides, type Line, type Point } from './pdfLines'
import type { Limits } from './core'
import { measure, type Row } from './measurements'

const gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const marked = (line: Line) => line.before !== undefined || line.after !== undefined

// A click on the terminal run fixes the sewing direction independently for each side.
// Do not guess which way to travel from a middle run.
export function walk(lines: Line[], first: Line) {
  const reverse = first.before !== undefined
  const result = [first]
  if (reverse && first.after !== undefined) return result
  let line = first
  while (true) {
    const id = reverse ? line.before : line.after
    if (id === undefined) return result
    const next = lines[id]
    if (!next || next.layer !== first.layer || result.includes(next) || result.length >= 64)
      return [first]
    result.push(next)
    line = next
  }
}

// Use the midpoint of the mouth of each V. Including the two arms in the
// seam would add the depth of the notch twice.
export function sections(path: Line[], count: number, factor: number, folded = false) {
  if (!count)
    return [
      Number(((folded && path[0].dart ? path[0].dart.length : path[0].length) * factor).toFixed(2)),
    ]
  if (count > path.length) throw Error('Not enough sections')
  const reverse = path[0].before !== undefined
  let half = 0,
    total = 0,
    previous = 0
  return path.slice(0, count).map((line, i) => {
    const next = path[i + 1]
    total += line.length + half
    half = !next ? 0 : reverse ? gap(line.start, next.end) / 2 : gap(line.end, next.start) / 2
    total += half
    const end = Math.round(total * factor * 100)
    const value = (end - previous) / 100
    previous = end
    return value
  })
}
export function walkRows(paths: Line[][], count: number, factor: number, folded = false): Row[] {
  const [a, b] = paths.map((path) => sections(path, count, factor, folded))
  return a.map((value, i) => ({ a: value.toFixed(2), b: b[i].toFixed(2), ease: '0' }))
}

export function stops(path: Line[], count: number) {
  const reverse = path[0].before !== undefined
  const start = reverse ? path[0].end : path[0].start
  const marks = path.slice(0, count).map((line, i): Point => {
    const end = reverse ? line.start : line.end
    if (!path[i + 1]) return end
    const next = reverse ? path[i + 1].end : path[i + 1].start
    return [(end[0] + next[0]) / 2, (end[1] + next[1]) / 2]
  })
  return [start, ...marks]
}

export const sizeName = (s: string) =>
  /^(?:[2-9]?X{0,4}[SL]|M|[0-9]{1,3}(?:\.5)?(?:\s*(?:cm|y|m))?)$/i.test(s.trim())

// Only transfer explicit selections across consistently ordered size layers.
// Matching uses drawing order, direction and proximity, never A/B length agreement.
function similar(a: Line, b: Line) {
  const dx = a.end[0] - a.start[0],
    dy = a.end[1] - a.start[1]
  const ux = b.end[0] - b.start[0],
    uy = b.end[1] - b.start[1]
  return (
    (a.before === undefined) === (b.before === undefined) &&
    (a.after === undefined) === (b.after === undefined) &&
    !!a.dart === !!b.dart &&
    gap(a.start, b.start) < 150 &&
    gap(a.end, b.end) < 150 &&
    dx * ux + dy * uy > 0.92 * Math.hypot(dx, dy) * Math.hypot(ux, uy)
  )
}

export function otherSizes(
  lines: Line[],
  layers: Map<string, string>,
  paths: Line[][],
  count: number,
  factor: number,
  limits: Limits,
  folded = false,
) {
  if (paths.length !== 2) return []
  const source = paths[0][0].layer
  if (!source || source !== paths[1][0].layer || !sizeName(layers.get(source) ?? '')) return []
  const groups = new Map<string, Line[]>()
  for (const [id, name] of layers) if (sizeName(name)) groups.set(id, [])
  if (
    groups.size < 2 ||
    groups.size > 64 ||
    new Set([...groups.keys()].map((id) => layers.get(id)!.trim().toUpperCase())).size !== groups.size
  )
    return []
  for (const l of lines) {
    if (folded && l.dart && l.dart.ids[0] !== l.id) continue
    groups.get(l.layer)?.push(l)
  }
  const base = groups.get(source)!
  const indices = paths.map(([l]) => base.indexOf(lines[folded && l.dart ? l.dart.ids[0] : l.id]))
  if (indices.includes(-1) || indices[0] === indices[1]) return []
  const comparable = (l: Line) => (folded && l.dart ? { ...l, end: lines[l.dart.ids.at(-1)!].end } : l)
  const template = indices.map((i) => walk(lines, base[i]).map(comparable))
  // Short marks elsewhere can change the line count in a size. When the user
  // chose the unique inset pair, locate that pair independently in each grade.
  const suggestion = !folded && suggestSides(base)
  const inset = suggestion && suggestion.every((l) => indices.includes(base.indexOf(l)))
  return [...groups].map(([id, group]) => {
    const size = { id, name: layers.get(id)! }
    let pair: Line[]
    if (inset) {
      const options = suggestSides(group)
      if (!options) return { ...size, match: null }
      const orders = [options, [...options].reverse()].filter((order) =>
        order.every((l, i) => similar(template[i][0], l)),
      )
      if (orders.length !== 1) return { ...size, match: null }
      pair = orders[0]
    } else {
      if (base.length !== group.length) return { ...size, match: null }
      pair = indices.map((i) => group[i])
    }
    const mapped = pair.map((l) => walk(lines, l))
    for (const [k, path] of mapped.entries()) {
      if (
        path.length !== template[k].length ||
        path.some((l, i) => !similar(template[k][i], comparable(l)))
      )
        return { ...size, match: null }
      if (inset) continue
      for (const offset of [-1, 1]) {
        const n = indices[k] + offset
        if (base[n] && !similar(comparable(base[n]), comparable(group[n])))
          return { ...size, match: null }
      }
    }
    const rows = walkRows(mapped, count, factor, folded)
    const result = measure(rows, 'mm', limits)
    if (!result.total || !result.peak) return { ...size, match: null }
    const peak = [result.total, result.peak, ...result.offsets].reduce((a, b) =>
      Math.abs(b.delta) > Math.abs(a.delta) ? b : a,
    )
    return {
      ...size,
      match: {
        pair,
        rows,
        delta: peak.delta,
        status: peak.status,
        total: result.total,
        parts: result.parts,
        offsets: result.offsets,
      },
    }
  })
}

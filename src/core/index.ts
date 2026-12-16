import { svgPathProperties } from 'svg-path-properties'

/** Coordinates and signed offsets are in millimetres on the stitching line. */
export type Point = { x: number; y: number }
export type Piece = {
  id: string
  name: string
  note: string
  label: Point
  grain?: [Point, Point]
  fold?: boolean
}
export type Span = { piece: string; start: number; count: number; reverse?: boolean }
/** Sew the first span, then the additional spans in order. No layout distance is counted. */
export type Edge = Span & { join?: Span[] }
export function spans(edge: Edge): Span[] {
  return [edge, ...(edge.join ?? [])]
}
export type Seam = {
  name: string
  a: Edge
  b: Edge
  /** Intentional A minus B per interval. A single interval may span many path commands. */
  ease: number[]
  /** Internal registration marks, in sewing order from the matched start. */
  marks?: { a: number[]; b: number[] }[]
  /** Expected changes in total B length for successive sizes. */
  grade?: number[]
}
export type Pattern = {
  source?: string
  width: number
  height: number
  sizes: string[]
  pieces: Piece[]
  seams: Seam[]
  paths: Record<string, string[]>
}
export type Rule = 'length' | 'balance' | 'grade'
export type Status = 'error' | 'warning' | 'pass'
export type Reading = {
  rule: Rule
  status: Status
  seam: number
  size: number
  a: number
  b: number
  expected: number
  delta: number
  interval: number
}
export type Limits = { warning: number; error: number }
export const defaults: Limits = { warning: 2, error: 5 }
export function measure(d: string): Parts {
  return new svgPathProperties(d).getParts()
}
export type Parts = ReturnType<InstanceType<typeof svgPathProperties>['getParts']>
export function edgeParts(parts: Parts, edge: Edge): Parts {
  const list = parts.slice(edge.start, edge.start + edge.count)
  return edge.reverse ? list.reverse() : list
}
export function along(parts: Parts, edge: Edge, offset: number): Point {
  for (const p of edgeParts(parts, edge)) {
    if (offset <= p.length + 1e-6)
      return p.getPointAtLength(
        Math.max(0, Math.min(p.length, edge.reverse ? p.length - offset : offset)),
      )
    offset -= p.length
  }
  throw Error('Point outside seam')
}
export function sum(values: number[]) {
  return values.reduce((n, v) => n + v, 0)
}
export function lengthOf(parts: Parts, edge: Edge) {
  if (edge.start < 0 || edge.count < 1 || edge.start + edge.count > parts.length)
    throw Error('Invalid edge range')
  return sum(edgeParts(parts, edge).map((p) => p.length))
}
/** Route distances are continuous even across separate pieces. */
export function route(edge: Edge, partsFor: (id: string) => Parts) {
  let total = 0
  const sections = spans(edge).map((span) => {
    const parts = partsFor(span.piece)
    const from = total
    const length = lengthOf(parts, span)
    if (!(length > 0 && Number.isFinite(length))) throw Error('Empty seam span')
    total += length
    return { span, from, to: total }
  })
  return { sections, total }
}
export function intervals(total: number, marks: number[] = []) {
  const spans = [...marks, total].map((end, i) => end - (marks[i - 1] ?? 0))
  if (spans.some((v) => !Number.isFinite(v) || v <= 0)) throw Error('Invalid seam length or notch order')
  return spans
}

/** Each pair gets a length check, a worst-interval check if marked, and optional grading. */
export function inspect(pattern: Pattern, limits: Limits = defaults): Reading[] {
  if (!(limits.warning > 0 && limits.warning < limits.error && Number.isFinite(limits.error)))
    throw Error('Invalid tolerances')
  const readings: Reading[] = []
  const geometry = new Map(pattern.pieces.map((p) => [p.id, pattern.paths[p.id].map(measure)]))
  pattern.seams.forEach(({ a, b, ease, marks, grade }, seam) => {
    let previous = 0
    pattern.sizes.forEach((_, size) => {
      function record(rule: Rule, x: number, y: number, expected: number, interval = -1) {
        const raw = Math.round((x - y - expected) * 1e6) / 1e6
        const delta = raw === 0 ? 0 : raw
        if (!Number.isFinite(delta)) throw Error('Invalid measurement')
        const status =
          Math.abs(delta) >= limits.error
            ? 'error'
            : Math.abs(delta) >= limits.warning
              ? 'warning'
              : 'pass'
        readings.push({ rule, status, seam, size, a: x, b: y, expected, delta, interval })
      }
      const getParts = (id: string) => geometry.get(id)![size]
      const left = route(a, getParts).total
      const right = route(b, getParts).total
      record('length', left, right, sum(ease))
      if (marks) {
        const x = intervals(left, marks[size].a)
        const y = intervals(right, marks[size].b)
        if (x.length !== ease.length || y.length !== ease.length) throw Error('Unpaired notches')
        const residual = x.map((v, i) => Math.abs(v - y[i] - ease[i]))
        const worst = residual.reduce((best, v, i) => (v > residual[best] + 1e-6 ? i : best), 0)
        record('balance', x[worst], y[worst], ease[worst], worst)
      } else if (ease.length !== 1) throw Error('Missing notches')
      if (size && grade) record('grade', right, previous, grade[size - 1])
      previous = right
    })
  })
  return readings
}

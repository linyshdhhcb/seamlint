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
export type Span = {
  piece: string
  start: number
  count: number
  reverse?: boolean
  range?: [number, number]
}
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
  /** Source permits unequal lengths without a numerical specification. */
  allowEase?: boolean
  easeConfirmed?: boolean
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
export type Residual = { delta: number; status: Status }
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
  /** Balance compares the distance from the seam start to this notch. */
  cumulative?: true
  /** Balance only. Signed residuals after planned ease, in sewing order. */
  segments?: Residual[]
  /** Cumulative residual at each internal mark, excluding the seam end. */
  offsets?: Residual[]
  needsEaseReview?: boolean
}
export type Finding = Reading & { combined?: Reading }
export function strongest(r: Finding) {
  return r.combined && Math.abs(r.combined.delta) > Math.abs(r.delta) ? r.combined : r
}

/** An explicit allowance without a target warrants review. Preserve raw severity. */
export function severity(r: Finding): Status {
  const status = strongest(r).status
  return r.needsEaseReview && status === 'error' ? 'warning' : status
}

/** Group correlated flags for review without modifying the original readings. */
export function findings(readings: Reading[]): Finding[] {
  const flagged = readings.filter((r) => r.status !== 'pass')
  const key = (r: Reading) => r.seam + '/' + r.size
  const totals = new Map(flagged.filter((r) => r.rule === 'length').map((r) => [key(r), r]))
  const issues: Finding[] = []
  for (const r of flagged) {
    if (r.rule === 'length') continue
    const total = totals.get(key(r))
    if (
      r.rule === 'balance' &&
      total &&
      Math.sign(total.delta) === Math.sign(r.delta) &&
      r.segments &&
      r.interval === r.segments.length - 1 &&
      r.segments.slice(0, -1).every((s) => s.status === 'pass') &&
      r.offsets?.length &&
      r.offsets.every((o) => o.status === 'pass')
    ) {
      issues.push({ ...r, combined: total })
      totals.delete(key(r))
    } else issues.push(r)
  }
  return issues
    .concat([...totals.values()])
    .sort((a, b) => Math.abs(strongest(b).delta) - Math.abs(strongest(a).delta))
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
  if (edge.range) {
    const [start, end] = edge.range
    const span = lengthOf(parts, edge)
    if (offset < 0 || offset > span + 1e-6) throw Error('Point outside range')
    offset += (edge.reverse ? 1 - end : start) * (span / (end - start))
  }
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
  const total = sum(edgeParts(parts, edge).map((p) => p.length))
  if (edge.range === undefined) return total
  if (!Array.isArray(edge.range) || edge.range.length !== 2 || !edge.range.every(Number.isFinite))
    throw Error('Invalid seam range')
  const [a, b] = edge.range
  if (a < 0 || b > 1 || a >= b) throw Error('Invalid seam range')
  return total * (b - a)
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

function validateLimits(limits: Limits) {
  if (!(limits.warning > 0 && limits.warning < limits.error && Number.isFinite(limits.error)))
    throw Error('Invalid tolerances')
}
/** Shared by entered lengths and geometric checks. */
export function compareLengths(
  x: number,
  y: number,
  expected: number,
  limits: Limits = defaults,
): Residual {
  validateLimits(limits)
  const raw = Math.round((x - y - expected) * 1e6) / 1e6
  const delta = raw === 0 ? 0 : raw
  if (!Number.isFinite(delta)) throw Error('Invalid measurement')
  const status =
    Math.abs(delta) >= limits.error ? 'error' : Math.abs(delta) >= limits.warning ? 'warning' : 'pass'
  return { delta, status }
}
/** Keep one balance reading per marked pair, including accumulated drift. */
export function inspect(pattern: Pattern, limits: Limits = defaults): Reading[] {
  validateLimits(limits)
  const readings: Reading[] = []
  const residual = (x: number, y: number, expected: number) => compareLengths(x, y, expected, limits)
  const geometry = new Map(pattern.pieces.map((p) => [p.id, pattern.paths[p.id].map(measure)]))
  pattern.seams.forEach(({ a, b, ease, marks, grade, allowEase, easeConfirmed }, seam) => {
    let previous = 0
    pattern.sizes.forEach((_, size) => {
      function record(rule: Rule, x: number, y: number, expected: number, interval = -1) {
        const row: Reading = {
          rule,
          ...residual(x, y, expected),
          seam,
          size,
          a: x,
          b: y,
          expected,
          interval,
        }
        if (allowEase && !easeConfirmed && rule !== 'grade') row.needsEaseReview = true
        readings.push(row)
        return row
      }
      const getParts = (id: string) => geometry.get(id)![size]
      const left = route(a, getParts).total
      const right = route(b, getParts).total
      record('length', left, right, sum(ease))
      if (marks) {
        const x = intervals(left, marks[size].a)
        const y = intervals(right, marks[size].b)
        if (x.length !== ease.length || y.length !== ease.length) throw Error('Unpaired notches')
        const segments = x.map((v, i) => residual(v, y[i], ease[i]))
        const worst = segments.reduce(
          (best, s, i) => (Math.abs(s.delta) > Math.abs(segments[best].delta) ? i : best),
          0,
        )
        let planned = 0
        let notch = -1,
          target = 0,
          peak = Math.abs(segments[worst].delta)
        const offsets = marks[size].a.map((v, i) => {
          planned += ease[i]
          const offset = residual(v, marks[size].b[i], planned)
          if (offset.status !== 'pass' && Math.abs(offset.delta) > peak) {
            notch = i
            peak = Math.abs(offset.delta)
            target = planned
          }
          return offset
        })
        const row =
          notch < 0
            ? record('balance', x[worst], y[worst], ease[worst], worst)
            : record('balance', marks[size].a[notch], marks[size].b[notch], target, notch)
        if (notch >= 0) row.cumulative = true
        row.segments = segments
        row.offsets = offsets
      } else if (ease.length !== 1) throw Error('Missing notches')
      if (size && grade) record('grade', right, previous, grade[size - 1])
      previous = right
    })
  })
  return readings
}

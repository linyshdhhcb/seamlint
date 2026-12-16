import { compareLengths, sum, type Limits } from './core'

export const blank = () => ({ a: '', b: '', ease: '0' })
export const columns = ['a', 'b', 'ease'] as const
export type Row = ReturnType<typeof blank>
export type Unit = 'cm' | 'mm'
export type Sheet = {
  rows: Row[]
  unit: Unit
  name: string
  scan?: boolean
  folded?: boolean
  scope?: { extent: number; available: number }
}
export const emptySheet = (): Sheet => ({ rows: [blank()], unit: 'mm', name: '' })
export const maxRows = 64
export const display = (n: number) => String(Number(n.toFixed(6)))
export const signed = (n: number) => (n > 0 ? '+' : '') + display(n)
const scale = (unit: Unit) => (unit === 'cm' ? 10 : 1)
const fromMm = (n: number, unit: Unit) => String(Number((n / scale(unit)).toFixed(7)))
const valid = (mm: number, signed: boolean) =>
  Number.isFinite(mm) && (signed || mm > 0) && Math.abs(mm) <= 100000

export function toMm(value: string, unit: Unit, signed: boolean) {
  const mm = Number(value) * scale(unit)
  if (!value.trim() || !valid(mm, signed)) return null
  const rounded = Number(mm.toFixed(6))
  return valid(rounded, signed) ? rounded : null
}

function rowFromMm(a: number, b: number, expected: number, unit: Unit): Row {
  return { a: fromMm(a, unit), b: fromMm(b, unit), ease: fromMm(expected, unit) }
}

export function canConvert(rows: Row[], unit: Unit) {
  return rows.every((row) =>
    columns.every((k) => row[k] === '' || toMm(row[k], unit, k === 'ease') !== null),
  )
}

export function convert(rows: Row[], from: Unit, to: Unit) {
  return rows.map((row) => {
    const converted = blank()
    for (const k of columns) {
      const value = toMm(row[k], from, k === 'ease')
      if (value === null && row[k] !== '') throw Error('Invalid measurement')
      converted[k] = value === null ? '' : fromMm(value, to)
    }
    return converted
  })
}

// v1.4 saved an untagged object. Only restore inputs, never computed verdicts or global settings.
export function readSaved(text: string): Sheet | 'report' | undefined {
  if (!text.trimStart().startsWith('{')) return
  const data = JSON.parse(text)
  if (data?.kind === 'seamlint-size-review') return 'report'
  if (
    data.version === 1 &&
    data.unit === 'mm' &&
    Array.isArray(data.comparisons) &&
    Array.isArray(data.results)
  )
    return 'report'
  if (
    data.kind !== 'seamlint-measurements' &&
    !(data.unit === 'mm' && data.sections && data.total && data.limits)
  )
    return
  if (
    data.unit !== 'mm' ||
    !Array.isArray(data.sections) ||
    !data.sections.length ||
    data.sections.length > maxRows
  )
    throw Error('Invalid measurement sheet')
  const unit = data.inputUnit === 'cm' ? 'cm' : 'mm'
  const rows = data.sections.map(({ a, b, expected }: { a: number; b: number; expected: number }) => {
    if (!valid(a, false) || !valid(b, false) || !valid(expected, true)) throw Error('Invalid length')
    return rowFromMm(a, b, expected, unit)
  })
  if (!canConvert(rows, unit)) throw Error('Invalid precision')
  const { extent, available } = data.scope ?? {}
  const validScope =
    Number.isInteger(extent) &&
    Number.isInteger(available) &&
    extent >= 0 &&
    extent <= available &&
    available <= maxRows
  return {
    unit,
    rows,
    ...(data.scan === true ? { scan: true } : {}),
    ...(typeof data.folded === 'boolean' ? { folded: data.folded } : {}),
    ...(validScope ? { scope: { extent, available } } : {}),
    name: typeof data.name === 'string' ? data.name.replace(/[\r\n]/g, ' ').slice(0, 60) : '',
  }
}

export function measure(rows: Row[], unit: Unit, limits: Limits) {
  const check = (a: number, b: number, expected: number) => ({
    a,
    b,
    expected,
    ...compareLengths(a, b, expected, limits),
  })
  const parts = rows.map((row) => {
    const [a, b, expected] = columns.map((k) => toMm(row[k], unit, k === 'ease'))
    return a === null || b === null || expected === null ? null : check(a, b, expected)
  })
  const validParts = parts.filter((p) => p !== null)
  const total =
    validParts.length === parts.length
      ? check(
          sum(validParts.map((p) => p.a)),
          sum(validParts.map((p) => p.b)),
          sum(validParts.map((p) => p.expected)),
        )
      : null
  const worst = parts.reduce(
    (best, p, i) => (Math.abs(p?.delta ?? 0) > Math.abs(parts[best]?.delta ?? 0) ? i : best),
    0,
  )
  const peak = parts[worst]
  let a = 0,
    b = 0,
    ease = 0
  const offsets = total
    ? validParts.slice(0, -1).map((part) => {
        a += part.a
        b += part.b
        ease += part.expected
        return check(a, b, ease)
      })
    : []
  const notch = offsets.reduce(
    (best, p, i) => (Math.abs(p.delta) > Math.abs(offsets[best].delta) ? i : best),
    0,
  )
  const status =
    total && peak
      ? [total, peak, ...offsets].reduce((largest, p) =>
          Math.abs(p.delta) > Math.abs(largest.delta) ? p : largest,
        ).status
      : null
  return { parts, total, worst, peak, status, offsets, notch }
}

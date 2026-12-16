import { test, expect } from 'vitest'
import { measure, inspect, findings, strongest, along, intervals, defaults } from '../src/core'
import { example, evaluate } from '../src/demo'

test('five sizes and designed sleeve ease pass', () => {
  const results = inspect(example([]))
  expect(results).toHaveLength(39)
  expect(results.every((r) => r.status === 'pass')).toBe(true)
})
test('cancellation is visible even with equal totals', () => {
  const results = inspect(example())
  const issues = results.filter((r) => r.status !== 'pass')
  expect(issues.map((r) => [r.rule, r.size, r.status])).toEqual([
    ['balance', 2, 'error'],
    ['grade', 4, 'warning'],
    ['length', 3, 'warning'],
  ])
  expect(issues[0].delta).toBe(8.4)
  expect(results.find((r) => r.seam === 0 && r.size === 2 && r.rule === 'length')?.delta).toBe(0)
})
test('negative deviations and inclusive thresholds', () => {
  const p = example([{ rule: 'balance', size: 4, mm: -5 }])
  expect(inspect(p).find((r) => r.status === 'error')?.delta).toBe(-5)
  expect(inspect(p, { warning: 5, error: 6 }).some((r) => r.status === 'warning')).toBe(true)
  expect(() => inspect(p, { warning: 3, error: 3 })).toThrow()
})
test('cumulative notch drift can reach the warning limit with all intervals passing', () => {
  const p = example([])
  const seam = p.seams[0]
  seam.ease = [-2, 1, 1, 0]
  seam.marks = p.sizes.map(() => ({ a: [47, 97, 149], b: [50, 100, 150] }))
  const row = inspect(p).find((r) => r.rule === 'balance')!
  expect(row).toMatchObject({
    cumulative: true,
    interval: 1,
    a: 97,
    b: 100,
    expected: -1,
    delta: -2,
    status: 'warning',
  })
  expect(row.segments?.map((s) => s.delta)).toEqual([-1, -1, 1, 1])
  expect(inspect(p, { warning: 2.1, error: 5 }).every((r) => r.status === 'pass')).toBe(true)
})
test('compound edges can be traversed backwards', () => {
  const parts = measure('M0 0 L0 20 L10 20 Z')
  const edge = { piece: 'a', start: 0, count: 2, reverse: true }
  expect(along(parts, edge, 12)).toEqual({ x: 0, y: 18 })
  expect(() => along(parts, edge, 31)).toThrow()
  expect(() => intervals(50, [12, 11])).toThrow()
})
test('partial spans use rest arclength before direction reversal', () => {
  const parts = measure('M0 0L0 40L60 40Z')
  const edge = { piece: 'A', start: 0, count: 2, range: [0.2, 0.7] as [number, number] }
  expect(along(parts, edge, 0)).toEqual({ x: 0, y: 20 })
  expect(along(parts, { ...edge, reverse: true }, 0).x).toBeCloseTo(30)
  expect(along(parts, { ...edge, reverse: true }, 50).y).toBeCloseTo(20)
  expect(() => along(parts, edge, 51)).toThrow()
  expect(() => along(parts, { ...edge, range: [0.9, 0.2] }, 0)).toThrow()
})

test('bad geometry associations fail closed', () => {
  const p = example()
  p.seams[0].a.count = 100
  expect(() => inspect(p)).toThrow()
})
test('multiple notches report the worst interval after signed ease', () => {
  const p = example([])
  const seam = p.seams[0]
  seam.ease = [1, -1, 0]
  seam.marks = p.sizes.map(() => ({ a: [51, 156], b: [50, 150] }))
  const row = inspect(p).find((r) => r.rule === 'balance')
  expect(row).toMatchObject({ interval: 1, expected: -1, delta: 6, status: 'error' })
  seam.marks[0].b = [50]
  expect(() => inspect(p)).toThrow('Unpaired notches')
})

test('a single final excess keeps both measurements and the more severe status', () => {
  const p = example([])
  const seam = p.seams[0]
  seam.ease = [-1, -4.5]
  const rows = inspect(p)
  const review = findings([...rows].reverse())
  expect(review).toHaveLength(5)
  expect(review[0]).toMatchObject({
    rule: 'balance',
    delta: 4.5,
    offsets: [{ delta: 1, status: 'pass' }],
    combined: { delta: 5.5, status: 'error' },
  })
  expect(strongest(review[0]).status).toBe('error')
  expect(rows.filter((r) => r.status !== 'pass')).toHaveLength(10)
  expect(findings(inspect(p, { warning: 1, error: 5 }))).toHaveLength(10)
  seam.ease = [1, -5]
  expect(strongest(findings(inspect(p))[0]).status).toBe('error')
})

test('cumulative offsets, extra interval failures, cancellations and grade remain visible', () => {
  const p = example([])
  const s = p.seams[0]
  s.marks = p.sizes.map(() => ({ a: [50, 150], b: [50, 150] }))
  s.ease = [-1, -1, -4]
  const rows = inspect(p)
  expect(rows[1].offsets).toEqual([
    { delta: 1, status: 'pass' },
    { delta: 2, status: 'warning' },
  ])
  expect(findings(rows)).toHaveLength(10)
  s.ease = [1, -2, -4]
  expect(findings(inspect(p))).toHaveLength(10)
  s.ease = [1, -1, -4]
  s.grade = [0, 6, 6, 6]
  const review = findings(inspect(p))
  expect(review).toHaveLength(6)
  expect(review[0].rule).toBe('grade')
  const shifted = findings(inspect(example([{ rule: 'balance', size: 1, mm: 8 }])))
  expect(shifted).toHaveLength(1)
  expect(shifted[0].combined).toBeUndefined()
  expect(shifted[0].segments?.map((s) => s.delta)).toEqual([8, -8])
})

test('seeded injection matrix includes true negatives', () => {
  const score = evaluate(defaults)
  expect(score).toEqual({ tp: 90, tn: 4590, fp: 0, fn: 0, seed: 42 })
  expect(evaluate({ warning: 15, error: 16 }).fn).toEqual(90)
})

import { test, expect } from 'vitest'
import { measure, inspect, along, intervals, defaults } from '../src/core'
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
test('compound edges can be traversed backwards', () => {
  const parts = measure('M0 0 L0 20 L10 20 Z')
  const edge = { piece: 'a', start: 0, count: 2, reverse: true }
  expect(along(parts, edge, 12)).toEqual({ x: 0, y: 18 })
  expect(() => along(parts, edge, 31)).toThrow()
  expect(() => intervals(50, [12, 11])).toThrow()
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

test('seeded injection matrix includes true negatives', () => {
  const score = evaluate(defaults)
  expect(score).toEqual({ tp: 90, tn: 4590, fp: 0, fn: 0, seed: 42 })
  expect(evaluate({ warning: 15, error: 16 }).fn).toEqual(90)
})

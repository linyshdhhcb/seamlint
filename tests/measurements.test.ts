import { describe, it, expect } from 'vitest'
import { blank, convert, measure, readSaved } from '../src/measurements'
import { defaults } from '../src/core'

describe('measurement sheets', () => {
  it('keeps the physical values, thresholds and planned ease when changing units', () => {
    const rows = [
      { a: '12.69', b: '12.19', ease: '0.3' },
      { a: '13.2', b: '14', ease: '-0.3' },
    ]
    const mm = convert(rows, 'cm', 'mm')
    expect(mm[0]).toEqual({ a: '126.9', b: '121.9', ease: '3' })
    expect(convert(mm, 'mm', 'cm')).toEqual(rows)
    const result = measure(rows, 'cm', defaults)
    expect(measure(mm, 'mm', defaults)).toEqual(result)
    expect(result.parts[0]).toMatchObject({ delta: 2, status: 'warning' })
    expect(result.parts[1]).toMatchObject({ delta: -5, status: 'error' })
    expect(result.total?.delta).toBe(-3)
    expect(measure([...mm, blank()], 'mm', defaults).total).toBeNull()
  })
  it('checks cumulative notch positions after signed ease, only for complete sheets', () => {
    const rows = [47, 50, 52, 51].map((a, i) => ({
      a: String(a),
      b: '50',
      ease: String([-2, 1, 1, 0][i]),
    }))
    const result = measure(rows, 'mm', defaults)
    expect(result.total?.status).toBe('pass')
    expect(result.parts.every((p) => p?.status === 'pass')).toBe(true)
    expect(result.offsets.map((p) => p.delta)).toEqual([-1, -2, -1])
    expect(result).toMatchObject({ status: 'warning', notch: 1 })
    expect(measure([...rows, blank()], 'mm', defaults)).toMatchObject({ status: null, offsets: [] })
  })
  it('reads older sheets without trusting their verdict or thresholds', () => {
    const data = readSaved(
      JSON.stringify({
        unit: 'mm',
        sections: [{ a: 150, b: 144, expected: 0, delta: 0, status: 'pass' }],
        total: {},
        limits: { warning: 8, error: 9 },
      }),
    )!
    if (data === 'report') throw Error('Expected manual sheet')
    expect(measure(data.rows, data.unit, defaults).total).toMatchObject({ status: 'error', delta: 6 })
  })
  it('rejects invalid lengths, units and excess rows while leaving unrelated formats alone', () => {
    expect(readSaved('<svg/>')).toBeUndefined()
    expect(readSaved('{"pattern":{}}')).toBeUndefined()
    const good = { a: 1, b: 2, expected: 0 }
    for (const sections of [
      [],
      [{ ...good, b: null }],
      [{ ...good, a: -1 }],
      [{ ...good, expected: '1' }],
      Array(65).fill(good),
    ]) {
      expect(() =>
        readSaved(JSON.stringify({ kind: 'seamlint-measurements', unit: 'mm', sections })),
      ).toThrow()
    }
    expect(() =>
      readSaved(JSON.stringify({ kind: 'seamlint-measurements', unit: 'cm', sections: [good] })),
    ).toThrow()
  })
})

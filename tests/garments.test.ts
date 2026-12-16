import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { inspect, findings, severity } from '../src/core'
import { parsePattern } from '../src/svg'
import { garmentFiles } from './garments'

const files = garmentFiles()
const reference = readFileSync('docs/garments.csv', 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((r) => r.split(','))
const classify = (v: number) => (Math.abs(v) >= 5 ? 'error' : Math.abs(v) >= 2 ? 'warning' : 'pass')

test('published panel coordinates, seam indices, independent integration and endpoint controls', () => {
  const tally = { pass: 0, warning: 0, error: 0 }
  let baseline = 0,
    edited = 0,
    max = 0,
    maxEdited = 0,
    positive = 0,
    negative = 0
  for (const [file, source] of Object.entries(files)) {
    if (file.startsWith('fc/')) continue
    const data = JSON.parse(source)
    const pattern = parsePattern(source)
    const readings = inspect(pattern)
    const rows = reference.filter((r) => r[0] === file)
    expect(readings, file).toHaveLength(rows.length)
    for (const [i, r] of readings.entries()) {
      const [, id, left, ai, right, bi, a, b, delta, one, eight] = rows[i]
      expect(+id).toBe(i)
      const seam = pattern.seams[i]
      const names = [seam.a, seam.b].map((e) => pattern.pieces.find((p) => p.id === e.piece)?.name)
      expect(names).toEqual([left, right])
      expect(data.pattern.stitches[i]).toEqual([
        { panel: left, edge: +ai },
        { panel: right, edge: +bi },
      ])
      const error = Math.max(
        Math.abs(r.a - Number(a)),
        Math.abs(r.b - Number(b)),
        Math.abs(r.delta - Number(delta)),
      )
      max = Math.max(max, error)
      expect(error, file + ' ' + i).toBeLessThan(0.01)
      expect(r.status).toBe(classify(+delta))
      tally[r.status]++
      baseline++

      const panel = data.pattern.panels[left]
      const [start, end] = panel.edges[Number(ai)].endpoints
      const [x, y] = panel.vertices[start],
        old = panel.vertices[end]
      const dx = old[0] - x,
        dy = old[1] - y
      for (const [mm, target] of [
        [1, Number(one)],
        [8, Number(eight)],
      ]) {
        const scale = (mm * data.properties.units_in_meter) / (1000 * Math.hypot(dx, dy))
        panel.vertices[end] = [old[0] + dx * scale, old[1] + dy * scale]
        const row = inspect(parsePattern(JSON.stringify(data)))[i]
        panel.vertices[end] = old
        const diff = Math.abs(row.delta - target)
        maxEdited = Math.max(maxEdited, diff)
        expect(diff, file + ' ' + i + ' +' + mm).toBeLessThan(0.01)
        expect(row.status, file + ' ' + i).toBe(classify(target))
        if (row.status === 'pass') negative++
        else positive++
        edited++
      }
    }
  }
  console.log({ baseline, edited, tally, max, maxEdited, positive, negative })
  expect(baseline).toBe(364)
  expect(edited).toBe(728)
  expect({ positive, negative }).toEqual({ positive: 385, negative: 343 })
  expect(tally).toEqual({ pass: 327, warning: 5, error: 32 })
}, 30000)

test('96 signed threshold controls on FoldCraft seams with no planned ease', () => {
  let count = 0
  for (const name of ['dress', 'tshirt']) {
    const file = files['fc/' + name]
    const data = JSON.parse(file)
    // Leave room around the contour so both signed edits remain in bounds.
    for (const panel of data.panels) {
      panel.pattern.width += 0.02
      panel.pattern.height += 0.02
      for (const v of panel.polygon.points) {
        v[0] += 0.01
        v[1] += 0.01
      }
    }
    for (const [i, seam] of data.seams.entries()) {
      expect(seam.allow_ease).toBe(false)
      const panel = data.panels.find((p: { id: string }) => p.id === seam.a.panel)
      const { edges, points } = panel.polygon
      const j = edges.indexOf(seam.a.edge),
        k = (j + 1) % points.length
      const [x, y] = points[j],
        end = points[k]
      const angle = Math.atan2(end[1] - y, end[0] - x)
      for (const shift of [-5, -4.99, -2, -1.99, 1.99, 2, 4.99, 5]) {
        points[k] = [
          end[0] + (Math.cos(angle) * shift) / 1000,
          end[1] + (Math.sin(angle) * shift) / 1000,
        ]
        const r = inspect(parsePattern(JSON.stringify(data)))[i]
        expect(r.delta).toBeCloseTo(shift, 5)
        expect(r.status).toBe(classify(shift))
        count++
      }
      points[k] = end
    }
  }
  expect(count).toBe(96)
})

test('FoldCraft whole contours and permitted local ease', () => {
  for (const [name, n] of [
    ['dress', 4],
    ['tshirt', 8],
    ['curved-panels', 1],
    ['two-panel', 2],
  ] as const) {
    const rows = inspect(parsePattern(files['fc/' + name]))
    expect(rows).toHaveLength(n)
    expect(findings(rows), name).toHaveLength(0)
  }
  const p = parsePattern(files['fc/local-ease'])
  expect(p.seams[0].b.reverse).toBe(true)
  const results = inspect(p)
  expect(results[0].delta).toBe(0)
  expect(results[1].delta).toBe(-120)
  expect(severity(findings(results)[0])).toBe('warning')
  p.seams[0].easeConfirmed = true
  expect(severity(findings(inspect(p))[0])).toBe('error')
  p.seams[0].ease = [-120, 120]
  expect(findings(inspect(p))).toHaveLength(0)
})

test('reject ambiguous scale, links, curve encodings and overlapping subranges', () => {
  const partial = JSON.parse(files['fc/partial-chain'])
  const p = parsePattern(files['fc/partial-chain'])
  expect(p.seams[0].a.join).toHaveLength(1)
  expect(p.seams[0].a.range?.[1]).toBeCloseTo(0.936799485, 8)
  expect(inspect(p)[0].delta).toBe(0)
  // Independent midpoint integration of both cubics, trimmed by normalized arclength.
  expect(inspect(p)[0].a).toBeCloseTo(704.629084, 3)
  partial.seams[0].a_tail = [partial.seams[0].a]
  expect(() => parsePattern(JSON.stringify(partial))).toThrow()
  const data = JSON.parse(files['gpg/tee'])
  const parse = () => parsePattern(JSON.stringify(data))
  const panel = data.pattern.panels.front
  const original = panel.edges[0]
  panel.edges[0] = { ...original, curvature: { type: 'unknown', params: [] } }
  expect(parse).toThrow()
  panel.edges[0] = { ...original, endpoints: [0, 0] }
  expect(parse).toThrow()
  panel.edges[0] = original
  data.pattern.stitches.push(data.pattern.stitches[0])
  expect(parse).toThrow()
  data.pattern.stitches.pop()
  data.pattern.stitches[0][0].edge = 9999
  expect(parse).toThrow()
  data.pattern.stitches.shift()
  delete data.properties.units_in_meter
  expect(parse).toThrow()
})

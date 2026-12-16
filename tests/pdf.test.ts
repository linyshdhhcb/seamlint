import { expect, it } from 'vitest'
import { suggestSides, markedRuns, pathData, type Line, type Point } from '../src/pdfLines'
import { walk, sections, otherSizes, stops } from '../src/pdfWalk'
import { defaults } from '../src/core'
function edge(id: number, x: number, y: number, length: number, layer = 'M'): Line {
  return { id, layer, d: '', start: [x, y], end: [x, y + length], length }
}
function polyline(pts: Point[]) {
  const lines: Line[] = []
  markedRuns(
    pts
      .slice(1)
      .map((p, i) => ({ points: [pts[i], p], length: Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]) })),
    lines,
    (run) => {
      const length = run.reduce((n, s) => n + s.length, 0)
      if (length >= 12)
        lines.push({
          id: lines.length,
          layer: 'M',
          length,
          d: pathData(run),
          start: run[0].points[0],
          end: run.at(-1)!.points[1],
        })
    },
  )
  return lines
}
it('measures to the centre of a V, supports reversed sewing order and ignores the arm length', () => {
  const lines = polyline([
    [0, 0],
    [0, 49],
    [7, 50],
    [0, 51],
    [0, 120],
  ])
  const path = walk(lines, lines[1])
  expect(sections(path, 0, 1)).toEqual([69])
  expect(sections(path, 1, 1)).toEqual([70])
  expect(sections(path, 2, 0.5)).toEqual([35, 25])
  expect(stops(path, 2)).toEqual([
    [0, 120],
    [0, 50],
    [0, 0],
  ])
})
it('does not join wider openings, sharp turns or guess a direction inside a chain', () => {
  for (const points of [
    [
      [0, 0],
      [0, 49],
      [7, 52],
      [0, 55],
      [0, 120],
    ],
    [
      [0, 0],
      [0, 49],
      [7, 50],
      [0, 51],
      [56, 95],
    ],
  ] as Point[][]) {
    const lines = polyline(points)
    expect(lines[0].after).toBeUndefined()
  }
  const lines = polyline([
    [0, 0],
    [0, 30],
    [7, 31],
    [0, 32],
    [0, 70],
    [7, 71],
    [0, 72],
    [0, 120],
  ])
  expect(walk(lines, lines[1])).toHaveLength(1)
})
it('reports skipped layers when paths are reordered, missing or ambiguous', () => {
  const layers = new Map([
    ['M', 'M'],
    ['L', 'L'],
    ['XL', 'XL'],
    ['U', 'labels'],
  ])
  const lines = [
    edge(0, 10, 0, 200),
    edge(1, 210, 0, 200),
    edge(2, 210, 0, 200, 'L'),
    edge(3, 10, 0, 200, 'L'),
    edge(4, 20, 0, 200, 'XL'),
  ]
  const pair = [[lines[0]], [lines[1]]]
  expect(otherSizes(lines, layers, pair, 0, 1, defaults).map((s) => s.match?.status)).toEqual([
    'pass',
    undefined,
    undefined,
  ])
  layers.set('other', 'M')
  expect(otherSizes(lines, layers, pair, 0, 1, defaults)).toEqual([])
})
it('suggests facing inset edges even when their lengths differ and rejects ambiguous layers', () => {
  const a = edge(1, 100, 30, 520),
    b = edge(2, 250, 30, 508)
  const edges = [a, edge(3, 110, 20, 540), b, edge(4, 240, 20, 528)]
  expect(suggestSides(edges)).toEqual([a, b])
  const near = edge(11, 143, 30, 508)
  expect(suggestSides([a, edges[1], near, edge(12, 133, 20, 528)])).toEqual([a, near])
  expect(suggestSides([...edges, edge(5, 265, 30, 510), edge(6, 255, 20, 535)])).toBeUndefined()
  expect(suggestSides(edges.map((l) => (l.start[0] > 200 ? { ...l, layer: 'L' } : l)))).toBeUndefined()
  expect(suggestSides([a, b, edge(7, 90, 20, 540), edge(8, 260, 20, 528)])).toBeUndefined()
})

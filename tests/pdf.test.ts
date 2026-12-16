import { expect, it } from 'vitest'
import { suggestSides, type Line } from '../src/pdfLines'
function edge(id: number, x: number, y: number, length: number, layer = 'M'): Line {
  return { id, layer, d: '', start: [x, y], end: [x, y + length], length }
}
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

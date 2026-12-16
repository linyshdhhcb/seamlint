import { expect, it } from 'vitest'
import { assemble, type Tile } from '../src/pdfTiles'
import type { Contour, Point } from '../src/pdfLines'

function panel(x: number, y: number, layer = 'M', width = 285): Contour {
  const p: Point[] = [
    [x, y],
    [x + width, y],
    [x + width, y + 80],
    [x, y + 80],
    [x, y],
  ]
  return {
    layer,
    box: [0, 0, 120, 130],
    segments: p.slice(1).map((end, i) => ({
      points: [p[i], end],
      length: Math.hypot(end[0] - p[i][0], end[1] - p[i][1]),
    })),
  }
}
function tile(index: number, x: number, labels: string[] = []): Tile {
  return { index, width: 120, height: 130, labels, contours: [panel(x, 15)] }
}

it('recovers one outline from shuffled overlapping views regardless of file order', () => {
  const result = assemble([tile(3, -190), tile(1, 10), tile(2, -90)])!
  expect(result.outlines).toHaveLength(1)
  expect(result.lines.map((l) => l.length)).toEqual([285, 80, 285, 80])
  expect(result.pitch[0]).toBe(100)
  expect(result.cells.find((c) => c.index === 1)?.x).toBe(0)
})
it('does not bridge a missing page, crop, inconsistent label or duplicate sheet', () => {
  const a = tile(1, 10),
    b = tile(2, -90),
    c = tile(3, -190)
  expect(assemble([a, b])).toBeUndefined()
  expect(assemble([a, c])).toBeUndefined()
  expect(assemble([a, b, c, tile(4, -90)])).toBeUndefined()
  expect(
    assemble([tile(1, 10, ['Page 1A']), tile(2, -90, ['Page 1C']), tile(3, -190, ['Page 1B'])]),
  ).toBeUndefined()
  b.contours[0].box = [24, 0, 120, 130]
  expect(assemble([a, b, c])).toBeUndefined()
})
it('keeps grades separate, excludes incomplete shapes and ignores scaled overview pages', () => {
  const pages = [tile(1, 10, ['Page 1A']), tile(2, -90, ['Page 1B']), tile(3, -190, ['Page 1C'])]
  for (const [i, p] of pages.entries()) p.contours.push(panel(10 - 100 * i, 15, 'L'))
  pages[0].contours.push(panel(20, 20, 'S'))
  const intro = tile(4, 10)
  intro.contours = [panel(10, 10, 'M', 60)]
  const result = assemble([intro, ...pages])!
  expect(result.incomplete).toBe(1)
  expect(result.cells).toHaveLength(3)
  expect(result.outlines.map((o) => o.layer)).toEqual(['M', 'L'])
})
it('rejects same-length shapes if a control point or layer differs', () => {
  const pages = [tile(1, 10), tile(2, -90), tile(3, -190)]
  pages[1].contours[0].segments[0].points[1][1] += 1
  expect(assemble(pages)).toBeUndefined()
  pages[1].contours = [panel(-90, 15, 'XL')]
  expect(assemble(pages)).toBeUndefined()
})

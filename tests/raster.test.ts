import { expect, it } from 'vitest'
import { overlap } from '../src/rasterJoin'
import { trace, type Gray } from '../src/raster'

function sheet(fn: (x: number, y: number) => boolean, w = 600, h = 600): Gray {
  const data = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = fn(x / 6, y / 6) ? 36 : 247
  return { w, h, data }
}

it('follows a closed curve without measuring the inner text or a pixel staircase', () => {
  const circle = sheet(
    (x, y) => Math.abs(Math.hypot(x - 50, y - 50) - 38) < 0.45 || Math.hypot(x - 50, y - 50) < 3,
  )
  const { outlines } = trace(circle, 100, 100)
  expect(outlines).toHaveLength(1)
  expect(Math.abs(outlines[0].perimeter - 76 * Math.PI)).toBeLessThan(1.7)
})
it('refuses clipped, open, blank and frame-only scans', () => {
  for (const im of [
    sheet(() => false),
    sheet((x, y) => Math.abs(Math.hypot(x - 50, y - 15) - 30) < 0.5),
    sheet((x, y) => Math.abs(Math.hypot(x - 50, y - 50) - 30) < 0.5 && x < 78),
    sheet((x, y) => Math.abs(Math.max(Math.abs(x - 50), Math.abs(y - 50)) - 46) < 0.5),
  ])
    expect(trace(im, 100, 100).lines).toEqual([])
})
it('recovers a vertical translation and rejects ambiguous overlaps', () => {
  const pattern = (x: number, y: number) =>
    Math.abs(x - 12 - y * 0.14) < 0.45 ||
    Math.abs(x - 78 + y * 0.16) < 0.45 ||
    Math.hypot(x - 40, y - 89) < 2
  expect(
    overlap(
      sheet(pattern),
      sheet((x, y) => pattern(x + 0.5, y + 80)),
    ),
  ).toEqual([3, 480])
  const rails = sheet((x) => Math.abs(x - 12) < 0.45 || Math.abs(x - 80) < 0.45)
  expect(overlap(rails, rails)).toBeUndefined()
  expect(
    overlap(
      rails,
      sheet(() => false),
    ),
  ).toBeUndefined()
})

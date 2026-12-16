import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { DOMParser } from '@xmldom/xmldom'
import { readFreeSewing } from '../src/freesewing'
import { inspect } from '../src/core'

const sample = readFileSync('examples/freesewing/Teagan38.svg', 'utf8')
function read(source: string) {
  return readFreeSewing(
    new DOMParser().parseFromString(source, 'image/svg+xml').documentElement as unknown as Element,
  )
}

test('translated cutting layouts and allowances do not affect seam checks', () => {
  const clean = read(sample)
  const changed = sample
    .replace(/<path class="fabric sa"[^>]+>/g, '')
    .replace(/transform="translate\([^"]+\)"/, 'transform="translate(100, 200)"')
  expect(changed).not.toEqual(sample)
  expect(read(changed)).toEqual(clean)
  expect(clean.seams[3].a.join).toEqual([{ piece: 'B', start: 2, count: 2, reverse: true }])
  expect(inspect(clean)[3].delta).toBeCloseTo(0.371, 3)
})

test.each([
  ['unverified version', sample.replace('4.10.2', '4.11.0')],
  ['scaled group', sample.replace(/transform="translate\([^"]+\)"/, 'transform="scale(2)"')],
  ['missing notch', sample.replace('#notch', '#other')],
  ['off-curve notch', sample.replace(/<use [^>]+>/, '<use x="100" y="100" xlink:href="#notch"/>')],
  ['other segment order', sample.replace('M 0,690', 'M 0,690 L 0,688')],
  ['inconsistent units', sample.replace('mm"', 'cm"')],
  ['missing back', sample.replace('-part-teagan.back', '-part-unrelated.back')],
])('reject %s without reporting a pass', (_, source) => {
  expect(source).not.toBe(sample)
  expect(() => read(source)).toThrow()
})

test('assembled routes reject invalid second spans', () => {
  const p = read(sample)
  p.seams[3].a.join![0].start = 999
  expect(() => inspect(p)).toThrow()
})

import { inspect, measure, spans, type Pattern, type Point } from './core/index.js'
import { readGarment } from './garment'
import { readFreeSewing } from './freesewing'
export const palette = [
  '#4089ea',
  '#0da884',
  '#7352e8',
  '#e45a93',
  '#ec8b2f',
  '#937337',
  '#148691',
  '#8d51a4',
]
export const maxBytes = 2_000_000

export function parsePattern(source: string): Pattern {
  if (source.length > maxBytes) throw Error('Pattern too large')
  const input = source.trimStart()
  return input.startsWith('{') ? readGarment(input) : parseSvg(input)
}

export function serialize(pattern: Pattern) {
  const { paths, ...meta } = pattern
  const xml = JSON.stringify(meta)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${meta.width}mm" height="${meta.height}mm" viewBox="0 0 ${meta.width} ${meta.height}" fill="none">
<metadata id="seamlint">${xml}</metadata>
${meta.pieces.flatMap((p) => paths[p.id].map((d, i) => `<path data-piece="${p.id}" data-index="${i}" stroke="${palette[i]}" d="${d}"/>`)).join('\n')}
</svg>`
}

function valid(test: unknown): asserts test {
  if (!test) throw Error('Invalid SeamLint SVG')
}
const label = (v: unknown) => typeof v === 'string' && v.trim() && v.length <= 60
const number = (v: number) => Number.isFinite(v) && Math.abs(v) <= 100000
const integer = (v: number) => Number.isInteger(v) && v >= 0
const list = (v: number[]) => Array.isArray(v) && v.length <= 64 && v.every(number)
const point = (p: Point) => number(p.x) && number(p.y)
const value = '-?(?:[0-9]{1,6}(?:[.][0-9]{1,16})?|[.][0-9]{1,16})'
const pair = value + '[ ,]+' + value
const pathGrammar = new RegExp(
  '^M *' +
    pair +
    '(?: *L *' +
    pair +
    '| *Q *' +
    pair +
    '[ ,]+' +
    pair +
    '| *C *' +
    pair +
    '[ ,]+' +
    pair +
    '[ ,]+' +
    pair +
    ')+ *Z$',
)

// Only geometry and plain strings cross this boundary. Never insert uploaded XML in the page.
export function parseSvg(source: string): Pattern {
  valid(
    source.length <= maxBytes &&
      !/<!DOCTYPE|<!ENTITY|<\?/i.test(source.replace(/^\s*<\?xml .*?\?>/, '')),
  )
  const root = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement
  valid(
    root.localName === 'svg' &&
      !root.getElementsByTagName('parsererror').length &&
      !root.hasAttribute('transform') &&
      !root.hasAttribute('style'),
  )
  if (root.hasAttribute('freesewing')) {
    const pattern = readFreeSewing(root)
    inspect(pattern)
    return pattern
  }
  const children = Array.from(root.children)
  const metadata = children.shift()
  valid(metadata?.localName === 'metadata' && metadata.id === 'seamlint' && !metadata.children.length)
  const p: Pattern = JSON.parse(metadata.textContent!)
  valid(p.source === undefined || label(p.source))
  valid(number(p.width) && number(p.height) && p.width >= 1 && p.height >= 1)
  valid(
    root.getAttribute('viewBox') === `0 0 ${p.width} ${p.height}` &&
      root.getAttribute('width') === p.width + 'mm' &&
      root.getAttribute('height') === p.height + 'mm',
  )
  valid(
    Array.isArray(p.sizes) &&
      p.sizes.length > 0 &&
      p.sizes.length <= 8 &&
      p.sizes.every(label) &&
      new Set(p.sizes).size === p.sizes.length,
  )
  valid(Array.isArray(p.pieces) && p.pieces.length > 0 && p.pieces.length <= 32)
  valid(children.length === p.pieces.length * p.sizes.length)
  p.paths = Object.create(null)
  for (const piece of p.pieces) {
    valid(
      typeof piece.id === 'string' &&
        /^[A-Za-z][A-Za-z0-9_-]{0,7}$/.test(piece.id) &&
        !p.paths[piece.id],
    )
    valid(
      label(piece.name) &&
        typeof piece.note === 'string' &&
        piece.note.length <= 60 &&
        point(piece.label),
    )
    valid(piece.fold === undefined || typeof piece.fold === 'boolean')
    valid(
      piece.grain === undefined ||
        (Array.isArray(piece.grain) && piece.grain.length === 2 && piece.grain.every(point)),
    )
    p.paths[piece.id] = []
  }
  for (const el of children) {
    valid(
      el.localName === 'path' &&
        !el.hasAttribute('transform') &&
        !el.hasAttribute('style') &&
        !el.children.length,
    )
    const id = el.getAttribute('data-piece') ?? '',
      i = Number(el.getAttribute('data-index'))
    valid(
      /^[0-7]$/.test(el.getAttribute('data-index') ?? '') &&
        p.paths[id] &&
        integer(i) &&
        i < p.sizes.length &&
        !p.paths[id][i],
    )
    const d = el.getAttribute('d')!.trim().replace(/\s+/g, ' ')
    valid(d.length <= 12000 && pathGrammar.test(d) && !/, *,/.test(d))
    const parts = measure(d)
    valid(
      parts.length >= 3 &&
        parts.length <= 256 &&
        parts.every((t) => number(t.length) && point(t.start) && point(t.end)),
    )
    p.paths[id][i] = d
  }
  valid(Array.isArray(p.seams) && p.seams.length > 0 && p.seams.length <= 128)
  for (const s of p.seams) {
    valid(s.easeConfirmed === undefined || typeof s.easeConfirmed === 'boolean')
    valid(s.allowEase === undefined || typeof s.allowEase === 'boolean')
    valid(label(s.name) && list(s.ease) && s.ease.length)
    for (const head of [s.a, s.b]) {
      if (head.join !== undefined)
        valid(
          Array.isArray(head.join) && head.join.length <= 7 && head.join.every((v) => !('join' in v)),
        )
      for (const edge of spans(head)) {
        valid(
          typeof edge.piece === 'string' &&
            p.paths[edge.piece] &&
            integer(edge.start) &&
            integer(edge.count),
        )
        valid(edge.reverse === undefined || typeof edge.reverse === 'boolean')
      }
    }
    if (s.grade !== undefined) valid(list(s.grade) && s.grade.length === p.sizes.length - 1)
    if (s.marks !== undefined)
      valid(
        Array.isArray(s.marks) &&
          s.marks.length === p.sizes.length &&
          s.marks.every((m) => list(m.a) && list(m.b) && m.a.length > 0),
      )
  }
  inspect(p)
  return p
}

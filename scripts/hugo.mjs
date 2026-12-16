// Development-only audit. See docs/hugo.md for the pinned, isolated installation.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

const resolve = createRequire(new URL('../work/real/package.json', import.meta.url)).resolve
const entry = (name) => pathToFileURL(resolve('@freesewing/' + name))
const sleeve = new URL('./sleeve.mjs', entry('hugo'))
const source = readFileSync(sleeve, 'utf8')
assert.equal(
  createHash('sha256').update(source).digest('hex'),
  'f06fdfd7e65f6d08e3abc2dcd4bf8058b9edc068fc7fd1f263f45b5ae06e2d32',
)

// Vary only the convergence limit and the curve used in the fitting loop.
// Never write to the installed package or apply these experiments to imported files.
const instrumented = source
  .replace(
    "ragDiff = store.get('raglen') - raglen",
    `
  if (process.env.HUGO_MODE === 'actual') {
    raglen = new Path().move(points.raglanTipFront)
      .curve(points.raglanTipFront, points.slopeFrontCp1, points.slopeFront)
      .curve(points.slopeFrontCp2, points.capQ4Cp2, points.bicepsLeft).length()
  }
  if (process.env.HUGO_MODE === 'back') {
    raglen = new Path().move(points.raglanTipBack)
      .curve(points.raglanTipBack, points.slopeBackCp2, points.slopeBack)
      .curve(points.slopeBackCp1, points.capQ1Cp1, points.bicepsRight).length()
    ragDiff = Number(process.env.HUGO_BACK_TARGET) - raglen
  } else ragDiff = store.get('raglen') - raglen
  store.set('audit', {iterations:runs+1, ragDiff})`,
  )
  .replace(
    'Math.abs(ragDiff) > 5 && runs < 10',
    `process.env.HUGO_MODE === 'stock'
       ? Math.abs(ragDiff) > 5 && runs < 10
       : Math.abs(ragDiff) > 0.0001 && runs < 60`,
  )
const hooks = registerHooks({
  load(url, ctx, next) {
    return url === sleeve.href
      ? { shortCircuit: true, format: 'module', source: instrumented }
      : next(url, ctx)
  },
})
const { Hugo } = await import(entry('hugo'))
hooks.deregister()
const models = await import(entry('models'))

// Independent of SVG parsing, SeamLint and FreeSewing's path length utilities.
// Integrate |B'(t)| by Simpson quadrature on the original drafting coordinates.
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
function cubic([a, b, c, d], end = 1) {
  function speed(t) {
    const u = 1 - t
    const axis = (k) => 3 * (u * u * (b[k] - a[k]) + 2 * u * t * (c[k] - b[k]) + t * t * (d[k] - c[k]))
    return Math.hypot(axis('x'), axis('y'))
  }
  const n = 4096
  let sum = speed(0) + speed(end)
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * speed((end * i) / n)
  return (sum * end) / (3 * n)
}
function toMark(curves, mark) {
  let walked = 0
  for (const curve of curves) {
    const [a, b, c, d] = curve
    function gap(t) {
      const u = 1 - t
      const axis = (k) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]
      return dist(mark, { x: axis('x'), y: axis('y') })
    }
    let lo = 0,
      hi = 1
    for (let i = 0; i < 90; i++) {
      const step = (hi - lo) / 3
      if (gap(lo + step) < gap(hi - step)) hi -= step
      else lo += step
    }
    if (gap(lo) < 0.001) return walked + cubic(curve, lo)
    walked += cubic(curve)
  }
  throw new Error('Sleeve mark off seam')
}
function draft(size, mode, sa = 10) {
  process.env.HUGO_MODE = mode
  const p = new Hugo({ measurements: models['cisMaleAdult' + size], sa }).draft()
  const store = p.setStores[0]
  const { iterations, ragDiff } = store.get('audit')
  if (mode !== 'stock') assert(Math.abs(ragDiff) <= 0.0001)
  const s = p.parts[0]['hugo.sleeve'].points
  return ['Front', 'Back'].map((side) => {
    const name = side.toLowerCase()
    const b = p.parts[0]['hugo.' + name].points
    const tip = 'raglanTip' + side
    const body =
      dist(b[tip], b.armholeHollow) +
      cubic([b.armholeHollow, b.armholeHollowCp1, b.armholeCp2, b.armhole])
    if (side === 'Front') assert(Math.abs(store.get('raglen') - body) < 0.01)
    const curves =
      side === 'Front'
        ? [
            [s[tip], s[tip], s.slopeFrontCp1, s.slopeFront],
            [s.slopeFront, s.slopeFrontCp2, s.capQ4Cp2, s.bicepsLeft],
          ]
        : [
            [s[tip], s[tip], s.slopeBackCp2, s.slopeBack],
            [s.slopeBack, s.slopeBackCp1, s.capQ1Cp1, s.bicepsRight],
          ]
    const length = cubic(curves[0]) + cubic(curves[1])
    const notch = toMark(curves, s[name + 'Notch']) - dist(b[tip], b.sleeveNotch)
    return { side, body, length, notch, excess: length - body, iterations, ragDiff }
  })
}
const csv = readFileSync(new URL('../docs/freesewing.csv', import.meta.url), 'utf8')
  .trim()
  .split(/\r?\n/)
  .map((s) => s.split(','))
const rows = [
  'size,side,body_mm,sleeve_mm,excess_mm,to_mark_mm,after_mark_mm,svg_excess_mm,svg_to_mark_mm,stock_iterations,stock_target_minus_proxy_mm,tight_excess_mm,fit_front_excess_mm,fit_back_excess_mm',
]
for (let size = 32; size <= 50; size += 2) {
  const stock = draft(size, 'stock')
  for (const sa of [0, 20]) assert.deepEqual(draft(size, 'stock', sa), stock)
  const tight = draft(size, 'tight')
  const actual = draft(size, 'actual')
  process.env.HUGO_BACK_TARGET = String(stock[1].body)
  const back = draft(size, 'back')
  assert(Math.abs(actual[0].excess) < 0.001 && Math.abs(back[1].excess) < 0.001)
  stock.forEach(({ side, body, length, notch, excess, iterations, ragDiff }, i) => {
    const find = (rule) =>
      csv.find((r) => r[0] === 'Hugo' + size && r[1] === side + ' raglan' && r[2] === rule)
    const total = find('length'),
      interval = find('balance')
    const svg = -Number(total[5]),
      svgMark = svg + Number(interval[5])
    assert.equal(interval[8], '2')
    assert(Math.abs(body - total[3]) < 0.01 && Math.abs(length - total[4]) < 0.01)
    assert(Math.abs(svg - excess) < 0.02 && Math.abs(svgMark - notch) < 0.02)
    rows.push(
      [
        size,
        side,
        ...[body, length, excess, notch, excess - notch, svg, svgMark].map((x) => x.toFixed(5)),
        iterations,
        ...[ragDiff, tight[i].excess, actual[i].excess, back[i].excess].map((x) => x.toFixed(5)),
      ].join(','),
    )
  })
}
const report = rows.join('\n') + '\n'
const output = new URL('../docs/hugo.csv', import.meta.url)
if (process.argv.includes('--write')) writeFileSync(output, report)
else assert.equal(readFileSync(output, 'utf8').replaceAll('\r', ''), report)
console.log(report)

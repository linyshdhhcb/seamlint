import { test, expect } from '@playwright/test'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { DOMParser as XmlReader } from '@xmldom/xmldom'
import { readFreeSewing } from '../src/freesewing'
import { inspect, findings } from '../src/core'

function read(xml: string) {
  const doc = new XmlReader().parseFromString(xml, 'image/svg+xml')
  return readFreeSewing(doc.documentElement as unknown as Element)
}
function fixtures(): Record<string, string> {
  const cases = JSON.parse(readFileSync('tests/fixtures/freesewing.json', 'utf8'))
  for (const name of readdirSync('examples/freesewing').filter((v) => v.endsWith('.svg'))) {
    cases[name.slice(0, -4)] = readFileSync('examples/freesewing/' + name, 'utf8')
  }
  if (process.env.FULL_DRAFTS) {
    for (const id of Object.keys(cases)) {
      const original = readFileSync('work/real/raw/' + id + '.svg', 'utf8')
      expect(read(original)).toEqual(read(cases[id]))
      cases[id] = original
    }
  }
  return cases
}

// This reference uses Blink on the original coordinates, independently of the
// application's length library, projection routine and repacked page layout.
function controls({ id, source }: { id: string; source: string }) {
  const xml = new DOMParser().parseFromString(source, 'image/svg+xml')
  const name = id.slice(0, -2).toLowerCase()
  const group = (part: string) =>
    xml.getElementById('fs-stack-' + name + '.' + part + '-part-' + name + '.' + part)!
  const outline = (part: string) => group(part).querySelector('path[class="fabric"]')!
  function commands(part: string) {
    return outline(part)
      .getAttribute('d')!
      .match(/[MLC][^MLCz]+/g)!
  }
  function curve(part: string, start: number, count: number) {
    const c = commands(part)
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute(
      'd',
      'M ' + c[start].trim().split(' ').at(-1) + ' ' + c.slice(start + 1, start + count + 1).join(' '),
    )
    return path
  }
  const len = (part: string, start: number, count = 1) => curve(part, start, count).getTotalLength()
  const side = name === 'penelope' ? 3 : name === 'aaron' ? 2 : 1
  const sideA = len('front', side, name === 'penelope' ? 2 : 1)
  const sideB = name === 'penelope' ? len('back', 7, 2) : len('back', side)
  const reference = [sideA - sideB]
  if (name === 'aaron') reference.push(len('front', 4) - len('back', 4))
  if (name === 'teagan' || name === 'sven') {
    const n = name === 'sven' ? 3 : 2
    reference.push(
      len('front', 2 + n) - len('back', 2 + n),
      len('sleeve', 3 - n) - len('sleeve', 9 - n),
      len('front', 2, n) + len('back', 2, n) - len('sleeve', 4 - n, 5),
    )
  }
  if (name === 'hugo')
    reference.push(
      len('sleeve', 4) - len('sleeve', 6),
      len('front', 2, 2) - len('sleeve', 2, 2),
      len('back', 2, 2) - len('sleeve', 7, 2),
    )
  const serialize = () => new XMLSerializer().serializeToString(xml)
  // Move the front side seam's hem endpoint. The original sleeve and back are untouched.
  const original = outline('front').getAttribute('d')!
  const c = commands('front')
  c[side] = c[side].trim().replace(/,(-?[0-9.]+)$/, (_, y) => ',' + (Number(y) + 9)) + ' '
  outline('front').setAttribute('d', c.join('') + (original.endsWith('z') ? 'z' : ''))
  const changed = serialize()
  outline('front').setAttribute('d', original)
  let shifted = ''
  if (name === 'teagan' || name === 'sven' || name === 'hugo') {
    // Slide a real registration mark, holding every outline fixed.
    const line = curve('front', 2, name === 'sven' ? 3 : 2)
    const mark = Array.from(group('front').querySelectorAll('use')).find(
      (el) => el.getAttribute('xlink:href') === '#notch',
    )!
    const x = Number(mark.getAttribute('x')),
      y = Number(mark.getAttribute('y'))
    const dist = (s: number) => {
      const q = line.getPointAtLength(s)
      return Math.hypot(q.x - x, q.y - y)
    }
    let lo = 0,
      hi = line.getTotalLength()
    for (let j = 0; j < 45; j++) {
      const step = (hi - lo) / 3
      if (dist(lo + step) < dist(hi - step)) hi -= step
      else lo += step
    }
    if (dist(lo) > 0.1) throw Error('Unexpected front notch in ' + id)
    const point = line.getPointAtLength(lo + 8)
    mark.setAttribute('x', point.x.toFixed(4))
    mark.setAttribute('y', point.y.toFixed(4))
    mark.removeAttribute('transform')
    shifted = serialize()
  }
  return { changed, shifted, reference }
}

test('50 FreeSewing drafts, native lengths and controlled edits', async ({ page }) => {
  test.setTimeout(90000)
  await page.goto('/#workspace')
  const files = fixtures()
  expect(Object.keys(files)).toHaveLength(50)
  const rows = ['draft,seam,rule,a_mm,b_mm,delta_mm,status,chromium_delta_mm,interval']
  let checks = 0,
    flagged = 0,
    sideHits = 0,
    notchHits = 0,
    errors = 0,
    warnings = 0,
    maxDiff = 0
  for (const id of Object.keys(files).sort()) {
    const source = files[id]
    const p = read(source),
      base = inspect(p)
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: id + '.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(source) })
    await expect(page.locator('.file')).toContainText(id + '.svg')
    const issues = findings(base)
    const hugo = id.startsWith('Hugo')
    await expect(page.locator('article')).toHaveCount(hugo ? 2 : 0)
    expect(issues).toHaveLength(hugo ? 2 : 0)
    for (const r of issues) {
      expect(r.interval).toBe(1)
      expect(r.combined?.rule).toBe('length')
      expect(r.offsets).toHaveLength(1)
      expect(Math.abs(r.offsets![0].delta)).toBeLessThan(0.12)
      expect(r.delta + r.offsets![0].delta).toBeCloseTo(r.combined!.delta, 5)
      if (r.status === 'error') errors++
      else warnings++
    }
    const { reference, changed, shifted } = await page.evaluate(controls, { id, source })
    const lengths = base.filter((r) => r.rule === 'length')
    expect(lengths).toHaveLength(reference.length)
    for (const r of base) {
      const ref = r.rule === 'length' ? reference[r.seam] : undefined
      if (ref !== undefined) maxDiff = Math.max(maxDiff, Math.abs(ref - r.delta))
      checks++
      if (r.status !== 'pass') flagged++
      rows.push(
        [
          id,
          p.seams[r.seam].name,
          r.rule,
          r.a.toFixed(4),
          r.b.toFixed(4),
          r.delta.toFixed(4),
          r.status,
          ref?.toFixed(4),
          r.interval < 0 ? '' : r.interval + 1,
        ].join(','),
      )
    }
    const side = inspect(read(changed))
    expect(side[0].status, id).toBe('error')
    expect(side[0].delta - base[0].delta, id).toBeGreaterThan(7)
    for (const [i, row] of side.entries()) {
      if (i === 0) continue
      expect(row.a).toBeCloseTo(base[i].a, 6)
      expect(row.b).toBeCloseTo(base[i].b, 6)
      expect(row.delta).toEqual(base[i].delta)
    }
    sideHits++
    if (shifted) {
      const edit = inspect(read(shifted))
      const index = hugo ? 3 : base.length - 1
      expect(edit.filter((_, i) => i !== index)).toEqual(base.filter((_, i) => i !== index))
      expect(edit[index]).toMatchObject({ rule: 'balance', status: 'error' })
      expect(Math.abs(edit[index].offsets![0].delta - base[index].offsets![0].delta)).toBeCloseTo(8, 1)
      if (hugo) {
        const review = findings(edit)
        expect(review).toHaveLength(3)
        expect(
          review
            .filter((r) => r.seam === 2)
            .map((r) => r.rule)
            .sort(),
        ).toEqual(['balance', 'length'])
      }
      notchHits++
    }
  }
  console.log({ checks, flagged, sideHits, notchHits, maxDiff })
  expect(maxDiff).toBeLessThan(0.05)
  expect({ checks, flagged, sideHits, notchHits, errors, warnings }).toEqual({
    checks: 190,
    flagged: 40,
    sideHits: 50,
    notchHits: 30,
    errors: 6,
    warnings: 14,
  })
  if (process.env.SAVE_AUDIT) writeFileSync('docs/freesewing.csv', rows.join('\n') + '\n')
  // Chromium's last decimals can vary by platform. Freeze the checker columns only.
  const stable = (line: string) =>
    line
      .split(',')
      .filter((_, i) => i !== 7)
      .join(',')
  expect(rows.map(stable)).toEqual(
    readFileSync('docs/freesewing.csv', 'utf8').trim().split(/\r?\n/).map(stable),
  )
})
test('a documented ease value persists in reports without changing geometry', async ({ page }) => {
  await page.goto('/#workspace')
  await page.locator('.file').click()
  await page.getByRole('button', { name: 'Hugo', exact: true }).click()
  await page.getByLabel('Check settings').click()
  await page.locator('summary').click()
  await page.getByLabel('Seam', { exact: true }).selectOption({ label: 'Back raglan' })
  // Test a hypothetical spec, not a recommendation for this design.
  await page.getByLabel('Interval 2').fill('-5')
  await page.getByText('Apply & run').click()
  await expect(page.locator('article')).toHaveCount(1)
  const report = page.waitForEvent('download')
  await page.getByText('Export report').click()
  const data = JSON.parse(readFileSync(await (await report).path(), 'utf8'))
  expect(data.flaggedSeamSizes).toBe(1)
  expect(data.rawFlagCount).toBe(2)
  expect(data.findings).toMatchObject([
    { seamIndex: 2, rules: ['length', 'balance'], status: 'warning' },
  ])
  expect(data.results).toHaveLength(6)
  expect(data.results[3].offsets[0].status).toBe('pass')
  expect(data.comparisons[3].ease).toEqual([0, -5])
  expect(data.results[4].delta).toBeCloseTo(-0.387, 2)
})

test('examples are selectable, compound intervals render and survive saving', async ({ page }) => {
  await page.goto('/#workspace')
  for (const name of ['Aaron', 'Penelope', 'Hugo', 'Teagan', 'Sven']) {
    await page.locator('.file').click()
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.locator('.file')).toContainText(name)
    await expect(page.locator('.piece')).toHaveCount(['Aaron', 'Penelope'].includes(name) ? 2 : 3)
    await expect(page.locator('article')).toHaveCount(name === 'Hugo' ? 2 : 0)
    if (name === 'Hugo') {
      await expect(page.getByText('4 flags grouped into 2 issues')).toBeVisible()
      await expect(page.locator('.trace')).toHaveCount(2)
      await expect(page.locator('.details .offset')).toContainText('0.00 mm')
      await expect(page.locator('.details .total')).toContainText('-5.39 mm')
    }
  }
  await page.locator('.tabs button').last().click()
  await page.locator('article').last().locator('button').click()
  await expect(page.locator('.trace polyline')).toHaveCount(3)
  await page.locator('.file').click()
  const downloaded = page.waitForEvent('download')
  await page.getByText('Save current SVG').click()
  const saved = readFileSync(await (await downloaded).path(), 'utf8')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'copy.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(saved) })
  await expect(page.locator('.file')).toContainText('copy.svg')
  await expect(page.locator('.stats .pass')).toContainText('5')
})

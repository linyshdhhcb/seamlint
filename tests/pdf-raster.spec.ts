import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'

// Original grayscale scans. The two 160 mm sheets overlap by 30 mm.
// A sloping edge and internal tick make registration unambiguous.
function pdf(tiled: boolean) {
  const w = 960,
    h = 840
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids ' +
      (tiled ? '[3 0 R 6 0 R] /Count 2' : '[3 0 R] /Count 1') +
      ' /MediaBox [0 0 453.543307 396.850394] >>',
  ]
  for (const n of tiled ? [0, 1] : [0]) {
    const pixels = Buffer.alloc(w * h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / 6 + n * 130,
          v = y / 6 + n
        const box = (a: number, b: number, c: number, d: number) =>
          Math.abs(Math.max(a - u, u - c, b - v, v - d)) < 0.4
        const ink = tiled
          ? Math.abs(Math.max(15 - u, u - 275, 12 + u * 0.18 - v, v - 120)) < 0.4 ||
            box(140, 72, 151, 81)
          : box(10, 10, 110, 50) || box(10, 68, 116, 123)
        pixels[y * w + x] = (ink ? 24 : 240) + ((x * y) % 12)
      }
    const id = objects.length + 1
    const stream = 'q 453.543307 0 0 396.850394 0 0 cm /Scan Do Q'
    const data = deflateSync(pixels).toString('latin1')
    objects.push(
      '<< /Type /Page /Parent 2 0 R /Contents ' +
        (id + 1) +
        ' 0 R /Resources << /XObject << /Scan ' +
        (id + 2) +
        ' 0 R >> >> >>',
      '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
      '<< /Type /XObject /Subtype /Image /Width ' +
        w +
        ' /Height ' +
        h +
        ' /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ' +
        data.length +
        ' >>\nstream\n' +
        data +
        '\nendstream',
    )
  }
  let text = '%PDF-1.6\n'
  const offsets = objects.map((o, i) => {
    const offset = text.length
    text += i + 1 + ' 0 obj\n' + o + '\nendobj\n'
    return String(offset).padStart(10, '0') + ' 00000 n \n'
  })
  const xref = text.length
  text +=
    'xref\n0 ' +
    (objects.length + 1) +
    '\n0000000000 65535 f \n' +
    offsets.join('') +
    'trailer\n<< /Root 1 0 R /Size ' +
    (objects.length + 1) +
    ' >>\nstartxref\n' +
    xref +
    '\n%%EOF\n'
  return { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(text, 'latin1') }
}
test('offline release opens a scan, checks the chosen lines and runs the lab without a server', async ({
  page,
  context,
}) => {
  test.setTimeout(60000)
  const requests: string[] = []
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  context.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url())
  })
  await context.setOffline(true)
  await page.goto(pathToFileURL('work/SeamLint.html').href)
  await page.locator('input[type=file]').setInputFiles(pdf(false))
  await expect(page.locator('.pdfTarget')).toHaveCount(8, { timeout: 20000 })
  const select = page.locator('.pdfLines')
  await select.selectOption('0')
  await select.selectOption('4')
  await page.locator('.scanConfirm input').check()
  await page.getByText('Check lengths', { exact: true }).click()
  await expect(page.locator('.manualResult')).toContainText('Check the full seam')
  await page.keyboard.press('Escape')
  await page.getByText('Open workspace', { exact: true }).click()
  await page.getByText('Test lab', { exact: true }).click()
  await page.getByText('Run benchmark', { exact: true }).click()
  await expect(page.locator('.scores')).toContainText('TP 90', { timeout: 15000 })
  expect(requests).toEqual([])
  expect(errors).toEqual([])
})

test('trace and calibrate an image PDF, confirm before comparing lengths', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 820 })
  await page.goto('/')
  await page.locator('input[type=file]').setInputFiles(pdf(false))
  await expect(page.locator('.pdfOutline')).toHaveCount(2, { timeout: 15000 })
  await expect(page.locator('.pdfTarget')).toHaveCount(8)
  await page.getByLabel('Show detected lines').uncheck()
  await expect(page.locator('.pdfTarget').first()).toBeHidden()
  await page.getByLabel('Show detected lines').check()
  const select = page.locator('.pdfLines')
  await select.selectOption('0')
  await page.locator('summary').click()
  await page.getByLabel('Known length in mm').fill('100')
  await page.getByText('Calibrate', { exact: true }).click()
  await select.selectOption('0')
  await select.selectOption('4')
  const [a, b] = (await page.locator('.pdfPick strong').allTextContents()).map(parseFloat)
  expect(a).toBe(100)
  expect(Math.abs(b - 106)).toBeLessThan(0.5)
  const check = page.getByText('Check lengths', { exact: true })
  await expect(check).toBeDisabled()
  await page.getByLabel('I checked the scale and endpoints').check()
  expect(await page.locator('dialog').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await check.click()
  await expect(page.getByText(/Scan estimate only/)).toBeVisible()
  await expect(page.locator('.manualResult')).toContainText('mm')
  await page.getByLabel('Seam name').fill('Sleeve')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save results' }).click()
  const buffer = readFileSync(await (await download).path())
  await page.keyboard.press('Escape')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'sleeve.json', mimeType: 'application/json', buffer })
  await expect(page.getByText(/Scan estimate only/)).toBeVisible()
  await expect(page.getByLabel('Seam name')).toHaveValue('Sleeve')
  const text = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save readable summary' }).click()
  expect(readFileSync(await (await text).path(), 'utf8')).toContain('Scan estimate only')
})
test('align independent image pages and measure a recovered trapezoid once', async ({ page }) => {
  await page.goto('/')
  await page.locator('input[type=file]').setInputFiles(pdf(true))
  await expect(page.getByText('Auto-join pages')).toBeEnabled({ timeout: 15000 })
  await expect(page.locator('.pdfOutline')).toHaveCount(0)
  await page.getByText('Auto-join pages').click()
  await expect(page.locator('.tileMap rect')).toHaveCount(2)
  await expect(page.locator('.pdfOutline')).toHaveCount(1)
  const lengths = (await page.locator('.pdfTarget title').allTextContents())
    .map((s) => parseFloat(s.split('·')[1]))
    .sort((a, b) => a - b)
  expect(lengths).toHaveLength(4)
  expect(Math.abs(lengths[2] - 260)).toBeLessThan(0.7)
  expect(Math.abs(lengths[3] - Math.hypot(260, 46.8))).toBeLessThan(0.7)
})

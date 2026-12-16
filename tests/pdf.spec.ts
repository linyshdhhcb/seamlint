import { test, expect, type Page } from '@playwright/test'

// Minimal original fixture, with genuine PDF streams, xref and a rotated page.
// The cubic from (0,0) through (0,50) and (50,50) to (50,0) is exactly 100 mm.
function pattern(tiled = false) {
  const stream = (data: string) => '<< /Length ' + data.length + ' >>\nstream\n' + data + '\nendstream'
  const tile = (offset: number) =>
    stream('q 2.83464567 0 0 2.83464567 ' + offset + ' 0 cm 10 40 m 310 40 l 304 110 l 10 110 l h S Q')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 5 0 R 7 0 R] /Count 3 /MediaBox [0 0 612 792] /Resources << >> >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
    tiled
      ? tile(0)
      : stream(
          'q 2.83464567 0 0 2.83464567 50 50 cm 0 0 m 0 50 50 50 50 0 c S 0 65 m 106 65 l S 0 100 m 0 160 l 75 160 l S 0 200 m 500 200 l S Q',
        ),
    '<< /Type /Page /Parent 2 0 R /Rotate ' + (tiled ? 0 : 90) + ' /Contents 6 0 R >>',
    tiled ? tile(-566.929134) : stream('q 2 0 0 2 20 20 cm 10 30 m 82 30 l S Q'),
    '<< /Type /Page /Parent 2 0 R /Contents 8 0 R >>',
    stream('0 0 100 150 re f'),
  ]
  let text = '%PDF-1.6\n'
  const offsets = objects.map((o, i) => {
    const offset = text.length
    text += i + 1 + ' 0 obj\n' + o + '\nendobj\n'
    return String(offset).padStart(10, '0') + ' 00000 n \n'
  })
  const xref = text.length
  text +=
    'xref\n0 9\n0000000000 65535 f \n' +
    offsets.join('') +
    'trailer\n<< /Root 1 0 R /Size 9 >>\nstartxref\n' +
    xref +
    '\n%%EOF\n'
  return Buffer.from(text)
}
async function open(page: Page) {
  await page.goto('/')
  const file = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Import pattern', exact: true }).click()
  await (await file).setFiles({ name: 'my.pattern.PDF', mimeType: 'application/pdf', buffer: pattern() })
  await expect(page.locator('.pdfTarget')).toHaveCount(4, { timeout: 15000 })
}
test('PDF curve, corners, clipping, actual line click, and size discrepancy', async ({ page }) => {
  await open(page)
  const options = page.locator('.pdfLines option')
  for (const [i, n] of ['100.00', '106.00', '60.00', '75.00'].entries())
    await expect(options.nth(i + 1)).toContainText(n + ' mm')
  await page.locator('.pdfLines').selectOption('0')
  // A horizontal SVG stroke has a zero-height bounding box. Click its midpoint.
  const point = await page.locator('[data-line="2"]').evaluate((el) => {
    const rect = el.getBoundingClientRect()
    return { x: rect.x + rect.width / 2, y: rect.y }
  })
  await page.mouse.click(point.x, point.y)
  await expect(page.locator('.pdfPick strong')).toHaveText(['100.00 mm', '106.00 mm'])
  await page.getByText('Check lengths', { exact: true }).click()
  await expect(page.locator('.manualResult')).toContainText('-6 mm')
  await page.getByText('Reselect PDF lines').click()
  await expect(page.locator('.pdfMark')).toHaveCount(2)
})
test('PDF calibration, cross-page selection and image fallback on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await open(page)
  await page.getByText('Auto-join pages').click()
  await expect(page.getByRole('alert')).toContainText('Could not verify')
  const lines = page.locator('.pdfLines')
  await lines.selectOption('0')
  await page.locator('summary').click()
  await page.getByLabel('Known length in mm').fill('50')
  await page.getByText('Calibrate', { exact: true }).click()
  await lines.selectOption('1')
  await page.locator('.pdfBar select').selectOption('2')
  await lines.selectOption('0')
  await expect(page.locator('.pdfPick strong')).toHaveText(['53.00 mm', '25.40 mm'])
  expect(await page.locator('dialog').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await page.locator('.pdfBar select').selectOption('3')
  await expect(page.getByText('No measurable lines')).toBeVisible()
  await page.getByText('Enter lengths instead').click()
  await expect(page.locator('.manual')).toBeVisible()
})

test('combine overlapping sheets, measure recovered sides once and return to a source page', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'skirt.pdf', mimeType: 'application/pdf', buffer: pattern(true) })
  await page.getByText('Auto-join pages').click()
  await expect(page.locator('.tileInfo')).toContainText('2 of 3 pages joined')
  await expect(page.locator('.pdfOutline')).toHaveCount(1)
  await expect(page.locator('.pdfTarget')).toHaveCount(4)
  await page.getByLabel('Show page numbers and joins').uncheck()
  await expect(page.locator('.tileMap')).toHaveCount(0)
  await page.locator('.pdfLines').selectOption('0')
  await page.locator('.pdfLines').selectOption('2')
  await page.getByText('Check lengths', { exact: true }).click()
  await expect(page.locator('.manualResult')).toContainText('A 300 mm · B 294 mm')
  await expect(page.locator('.manualResult')).toContainText('+6 mm')
  await page.getByText('Reselect PDF lines').click()
  await page.locator('.pdfBar select').first().selectOption('1')
  await expect(page.locator('.pdfOutline')).toHaveCount(0)
  await page.getByRole('button', { name: 'Joined view' }).click()
  await expect(page.locator('.pdfTarget')).toHaveCount(4)
})

test('return to the same PDF comparison without losing edits, then select a different pair', async ({
  page,
}) => {
  await open(page)
  const select = page.locator('.pdfLines')
  const check = page.getByText('Check lengths', { exact: true })
  await select.selectOption('0')
  await select.selectOption('1')
  await check.click()
  await page.getByLabel('Seam name').fill('Right sleeve')
  await page.getByLabel('Ease 1').fill('-6')
  await page.getByRole('button', { name: 'cm', exact: true }).click()
  await page.getByText('Add section').click()
  await page.getByLabel('Edge A 2').fill('9.3')
  await page.getByText('Reselect PDF lines').click()
  await check.click()
  await expect(page.getByLabel('Seam name')).toHaveValue('Right sleeve')
  await expect(page.getByLabel('Ease 1')).toHaveValue('-0.6')
  await expect(page.getByLabel('Edge A 2')).toHaveValue('9.3')
  await page.getByText('Reselect PDF lines').click()
  await select.selectOption('2')
  await check.click()
  await expect(page.getByLabel('Ease 1')).toHaveValue('0')
  await expect(page.getByLabel('Edge A 2')).toHaveCount(0)
  await expect(page.locator('.manualResult')).toContainText('B 60 mm')
})

test('dropping a different PDF into a joined view starts a fresh document', async ({ page }) => {
  await page.goto('/')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'tiled.pdf', mimeType: 'application/pdf', buffer: pattern(true) })
  await page.getByText('Auto-join pages').click()
  await expect(page.locator('.tileMap')).toBeVisible()
  await page.locator('.pdfLines').selectOption('1')
  await page.getByRole('button', { name: 'Zoom in' }).click()
  const dataTransfer = await page.evaluateHandle((source) => {
    const d = new DataTransfer()
    d.items.add(new File([source], 'new.pdf', { type: 'application/pdf' }))
    return d
  }, pattern().toString())
  await page.locator('dialog section').dispatchEvent('drop', { dataTransfer })
  await expect(page.locator('.pdfBar')).toContainText('new.pdf', { timeout: 15000 })
  await expect(page.locator('.pdfBar')).toContainText('1×')
  await expect(page.locator('.tileMap')).toHaveCount(0)
  await expect(page.locator('.pdfPick strong')).toHaveCount(0)
  await expect(page.locator('.pdfLines')).toContainText('106.00 mm')
})

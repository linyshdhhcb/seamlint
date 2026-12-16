import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { example } from '../src/demo'
import { serialize } from '../src/svg'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function upload(page: Page, svg: string) {
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'custom.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) })
}
test.beforeEach(async ({ page }) => {
  await page.goto('/#workspace')
  await expect(page.locator('article')).toHaveCount(3)
})
test('match markers, layers, zoom and grading detail', async ({ page }) => {
  await expect(page.locator('.details')).toContainText('+8.4 mm')
  await expect(page.locator('.total')).toContainText('0.0 mm')
  await page.locator('.trace text').nth(2).click()
  await expect(page.locator('.details')).toContainText('+2.8 mm')
  await button(page, 'M').click()
  await expect(page.locator('.trace')).toHaveCount(1)
  await button(page, 'L').click()
  await expect(page.locator('.trace')).toHaveCount(1)
  await button(page, 'Show all').click()
  await button(page, 'Visibility Sleeve').click()
  await expect(page.locator('.piece')).toHaveCount(3)
  await button(page, 'Zoom in').click()
  await expect(page.locator('.zoom')).toContainText('125%')
  await page.keyboard.press('0')
  await expect(page.locator('.zoom')).toContainText('100%')
  await page.getByRole('button', { name: /Passed 36/ }).click()
  await expect(page.locator('article')).toHaveCount(36)
})
test('round trip the SVG and report without sending user files', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (req) => requests.push(req.url()))
  await page.locator('.file').click()
  const pending = page.waitForEvent('download')
  await button(page, 'Save current SVG').click()
  const file = await pending
  const svg = await readFile(await file.path(), 'utf8')
  await upload(page, svg)
  await expect(page.locator('.file')).toContainText('custom.svg')
  await expect(page.locator('article')).toHaveCount(3)
  const saved = page.waitForEvent('download')
  await button(page, 'Export report').click()
  const report = JSON.parse(await readFile(await (await saved).path(), 'utf8'))
  expect(report.results).toHaveLength(39)
  expect(report.results.find((r: { delta: number }) => r.delta === 8.4)).toMatchObject({
    rule: 'balance',
    size: 'M',
  })
  expect(requests).toEqual([])
})
test('reject unsupported geometry and preserve the last good document', async ({ page }) => {
  const svg = serialize(example())
  for (const invalid of [
    '<svg/>',
    svg.replace('width="780mm"', 'width="10cm"'),
    svg.replace('<path', '<path transform="scale(3)"'),
    svg.replace('data-index="0"', 'data-index="2"'),
    svg.replace('"start":3', '"start":99'),
    svg.replace('"a":[118]', '"a":[-4]'),
    svg.replace('</svg>', '<script/></svg>'),
  ]) {
    await upload(page, invalid)
    await expect(page.getByRole('alert')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.file')).toContainText('Boxy Tee.svg')
  }
  await upload(page, serialize(example([])))
  await expect(page.locator('.empty')).toContainText('All checks passed')
})
test('tolerances, lab and injected SVG', async ({ page }) => {
  await button(page, 'Check settings').click()
  await page.getByLabel('Warning (mm)').fill('9')
  await expect(button(page, 'Apply & run')).toBeDisabled()
  await page.getByLabel('Error (mm)').fill('10')
  await button(page, 'Apply & run').click()
  await expect(page.locator('.empty')).toBeVisible()
  await page.reload()
  await button(page, 'Test lab').click()
  await button(page, 'Run benchmark').click()
  await expect(page.locator('.scores')).toContainText('TP 90', { timeout: 15000 })
  await button(page, 'Inject fault').click()
  await expect(page.locator('article')).toHaveCount(1)
  await upload(page, serialize(example([{ size: 1, rule: 'length', mm: 11.2 }])))
  await expect(page.locator('.file')).toContainText('custom.svg')
})
test('standalone two-panel fixture exposes cancellation and can be corrected', async ({ page }) => {
  const svg = await readFile('examples/two-panels.svg', 'utf8')
  await upload(page, svg)
  await expect(page.locator('.details')).toContainText('+8.0 mm')
  await expect(page.locator('.total')).toContainText('0.0 mm')
  await expect(page.locator('article')).toHaveCount(1)
  await upload(page, svg.replace('[108]', '[100]'))
  await expect(page.locator('.empty')).toContainText('All checks passed')
})

test('narrow screens, theme and language', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await button(page, 'Results').click()
  await expect(page.locator('.details')).toBeVisible()
  await button(page, 'Close').click()
  await button(page, 'Toggle theme').click()
  await button(page, 'Switch to Chinese').click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(page, '图层').click()
  await expect(button(page, '测试实验室')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

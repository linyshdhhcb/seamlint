import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function download(page: Page, name: string) {
  const pending = page.waitForEvent('download')
  await button(page, name).click()
  return readFileSync(await (await pending).path(), 'utf8')
}

test('four small section errors cancel but the second notch is 3 mm out in both workflows', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('.byHand').click()
  for (let i = 1; i <= 4; i++) {
    if (i !== 1) await button(page, 'Add section').click()
    await page.getByLabel('Edge A ' + i).fill(i <= 2 ? '51.5' : '48.5')
    await page.getByLabel('Edge B ' + i).fill('50')
  }
  await expect(page.locator('.manualResult .warning').first()).toBeVisible()
  await expect(page.locator('.manualResult')).toContainText('Start to notch 2')
  const data = JSON.parse(await download(page, 'Save results'))
  expect(data.total.status).toBe('pass')
  expect(data.status).toBe('warning')
  expect(data.offsets.map((o: { delta: number }) => o.delta)).toEqual([1.5, 3, 1.5])
  expect(await download(page, 'Save readable summary')).toContain('Start to notch 2')
  await button(page, 'cm').click()
  await page.getByLabel('Ease 1').fill('0.15')
  await page.getByLabel('Ease 4').fill('-0.15')
  await expect(page.locator('.manualResult')).toContainText('Within tolerance')
  await page.keyboard.press('Escape')
  const source = readFileSync('examples/two-panels.svg', 'utf8')
    .replace('[0,0]', '[0,0,0,0]')
    .replaceAll('[100]', '[50,100,150]')
    .replace('[108]', '[51.5,103,151.5]')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'drift.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(source) })
  await expect(page.locator('.stats .warning span')).toHaveText('1')
  await expect(page.locator('.details')).toContainText('Start to notch 2')
  await expect(page.locator('.details')).toContainText('+3.0 mm')
  const traces = page.locator('.trace polyline')
  await expect(traces).toHaveCount(2)
  expect(
    await traces.evaluateAll((els) => els.map((e) => (e as SVGPolylineElement).getTotalLength())),
  ).toEqual([103, 100])
  const report = JSON.parse(await download(page, 'Export report'))
  expect(report.results.find((r: { cumulative?: boolean }) => r.cumulative)).toMatchObject({
    interval: 1,
    delta: 3,
    status: 'warning',
  })
  expect(await download(page, 'Summary (.txt)')).toContain('Start to notch 2')
})

test('canvas tools, wheel, pan, layers, both results tabs and full screen', async ({ page }) => {
  await page.goto('/#workspace')
  const paper = page.locator('.paper'),
    draft = page.locator('.draft')
  await button(page, 'Toggle all pieces').click()
  await expect(page.locator('.piece')).toHaveCount(0)
  await button(page, 'Toggle all pieces').click()
  await page.locator('.shape button:first-child').first().click()
  await expect(page.locator('.piece.selected')).toHaveCount(1)
  await page.locator('.piece').first().locator('.letter').click()
  await expect(page.locator('.piece.selected')).toHaveCount(0)
  await button(page, 'Dot grid').click()
  await page.keyboard.press('h')
  await expect(button(page, 'Pan (H)')).toHaveAttribute('aria-pressed', 'true')
  const initial = await draft.boundingBox()
  const box = (await paper.boundingBox())!
  await page.mouse.move(box.x + 85, box.y + 151)
  await page.mouse.down()
  await page.mouse.move(box.x + 135, box.y + 171, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => Math.round((await draft.boundingBox())!.x - initial!.x)).toBe(50)
  await page.mouse.wheel(0, -200)
  await expect(page.locator('.zoom')).not.toContainText('100%')
  await button(page, 'Fit pattern (0)').click()
  await expect(page.locator('.zoom')).toContainText('100%')
  await button(page, 'Zoom out').click()
  await expect(page.locator('.zoom')).toContainText('80%')
  await page.locator('.zoom .mono').click()
  await page.locator('.finding').last().click()
  await expect(button(page, 'Dot grid')).toHaveAttribute('aria-pressed', 'false')
  await expect(button(page, 'Pan (H)')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('v')
  await button(page, 'Full canvas').click()
  await expect(page.locator('.right')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('.right')).toBeVisible()
  await page.locator('.tabs button').last().click()
  await page.locator('.finding').first().click()
  await expect(page.locator('.trace text').last()).toHaveText('✓')
  await page.locator('.tabs button').first().click()
  await expect(page.locator('.finding')).toHaveCount(3)
  await expect(page.locator('.trace text')).toHaveText(['1', '2', '3'])
  await button(page, 'Run checks').click()
  await expect(page.locator('[role=status]')).toContainText('39 checks')
  await expect(button(page, 'Dot grid')).toHaveAttribute('aria-pressed', 'false')
})

test('settings validation, reset, wrong file recovery and example download round trip', async ({
  page,
}) => {
  await page.goto('/#workspace')
  await button(page, 'Check settings').click()
  const apply = button(page, 'Apply & run')
  for (const value of ['0.05', '-1', '5', '10']) {
    await page.getByLabel('Warning (mm)').fill(value)
    await expect(apply).toBeDisabled()
  }
  await page.getByLabel('Warning (mm)').fill('0.1')
  await page.getByLabel('Error (mm)').fill('1000')
  await expect(apply).toBeDisabled()
  await button(page, 'Reset thresholds').click()
  await expect(page.getByLabel('Warning (mm)')).toHaveValue('2')
  await expect(page.getByLabel('Error (mm)')).toHaveValue('5')
  await apply.click()
  await page.locator('.file').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Import pattern' }).click()
  const example = await download(page, 'Download example')
  const input = page.locator('input[type=file]')
  for (const [name, size, msg] of [
    ['image.png', 1, 'photos'],
    ['too-large.svg', 2000001, '2 MB'],
    ['too-large.pdf', 25 * 1024 * 1024 + 1, '25 MB'],
  ] as const) {
    await input.setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.alloc(size) })
    await expect(page.getByRole('alert')).toContainText(msg)
  }
  const chooser = page.waitForEvent('filechooser')
  await button(page, 'Choose PDF, SVG or JSON').click()
  await (
    await chooser
  ).setFiles({ name: 'download.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(example) })
  await expect(page.locator('.file')).toContainText('download.svg')
  await expect(page.locator('.finding')).toHaveCount(3)
})

test('narrow workspace navigation, drawer dismissal and landscape marker access', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/#workspace')
  await expect(page.locator('.file')).toHaveAccessibleName(/Boxy Tee/)
  for (const name of ['Layers', 'Results']) {
    await button(page, name).click()
    await expect(page.locator('aside.shown')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('aside.shown')).toHaveCount(0)
  }
  await page.setViewportSize({ width: 568, height: 320 })
  await expect(page.locator('.board.compact')).toBeVisible()
  for (let i = 0; i < 3; i++) {
    await page.locator('.trace text').nth(i).click()
    await expect(page.locator('.finding').nth(i)).toHaveAttribute('aria-expanded', 'true')
    await button(page, 'Close').click()
  }
  await button(page, 'Full canvas').click()
  await button(page, 'Run checks').click()
  await expect(page.locator('aside.shown')).toBeVisible()
})

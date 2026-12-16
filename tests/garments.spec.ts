import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { inspect, findings } from '../src/core'
import { parsePattern, serialize } from '../src/svg'
import { garmentFiles } from './garments'

async function open(page: Page, name: string, text: string) {
  await page.locator('input[type=file]').setInputFiles({
    name,
    mimeType: name.endsWith('.json') ? 'application/json' : 'image/svg+xml',
    buffer: Buffer.from(text),
  })
  await expect(page.locator('.file')).toContainText(name)
}

test('33 third-party JSON files and their SVG inspection copies', async ({ page }) => {
  test.setTimeout(90000)
  const reduced = garmentFiles()
  const files = garmentFiles(!!process.env.FULL_GARMENTS)
  expect(Object.keys(files)).toHaveLength(33)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#workspace')
  for (const [key, text] of Object.entries(files)) {
    const p = parsePattern(text)
    expect(p).toEqual(parsePattern(reduced[key]))
    const name = key.replace('/', '-')
    const rows = inspect(p)
    for (const [ext, body] of [
      ['json', text],
      ['svg', serialize(p)],
    ]) {
      await open(page, name + '.' + ext, body)
      await expect(page.locator('.piece')).toHaveCount(p.pieces.length)
      await expect(page.locator('article')).toHaveCount(findings(rows).length)
      await expect(page.locator('.stats .pass span')).toHaveText(
        String(rows.filter((r) => r.status === 'pass').length),
      )
    }
  }
  expect(errors).toEqual([])
})

test('source permission, interval targets and report survive an inspection copy', async ({ page }) => {
  await page.goto('/#workspace')
  await open(page, 'local-ease.json', garmentFiles()['fc/local-ease'])
  await expect(page.locator('.stats .error span')).toHaveText('0')
  await expect(page.locator('.stats .warning span')).toHaveText('1')
  await expect(page.getByText('Review planned ease')).toBeVisible()
  await page.getByLabel('Check settings').click()
  await page.locator('summary').click()
  await page.getByLabel('Interval 1').fill('-120')
  await page.getByLabel('Interval 2').fill('120')
  await page.getByLabel('Planned ease confirmed').check()
  await page.getByText('Apply & run').click()
  await expect(page.locator('.stats .pass span')).toHaveText('2')
  await page.locator('.file').click()
  const save = page.waitForEvent('download')
  await page.getByText('Save current SVG').click()
  const svg = await save
  expect(svg.suggestedFilename()).toBe('local-ease-seamlint.svg')
  await open(page, 'copy.svg', readFileSync(await svg.path(), 'utf8'))
  const getReport = page.waitForEvent('download')
  await page.getByText('Export report').click()
  const report = JSON.parse(readFileSync(await (await getReport).path(), 'utf8'))
  expect(report.comparisons[0]).toMatchObject({
    allowEase: true,
    easeConfirmed: true,
    ease: [-120, 120],
  })
  expect(report.rawFlagCount).toBe(0)
})

test('four JSON examples load offline and malformed input preserves last good pattern', async ({
  page,
}) => {
  await page.goto('/#workspace')
  await page.context().setOffline(true)
  for (const name of ['GPG tee', 'FoldCraft dress', 'GarmentCode pencil dress', 'GarmentCode hoodie']) {
    await page.locator('.file').click()
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.locator('.file')).toContainText('.json')
  }
  await page.locator('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"pattern":{}}'),
  })
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('.file')).toContainText('hoody_mean_specification.json')
})

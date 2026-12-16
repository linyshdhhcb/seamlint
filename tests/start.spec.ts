import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()

test('drop a supported file without entering the tutorial', async ({ page }) => {
  await page.goto('/')
  const dataTransfer = await page.evaluateHandle(
    (source) => {
      const drag = new DataTransfer()
      drag.items.add(new File([source], 'tee.json', { type: 'application/json' }))
      return drag
    },
    readFileSync('examples/garments/tee.json', 'utf8'),
  )
  await page.locator('.app').dispatchEvent('dragover', { dataTransfer })
  await expect(page.locator('.dropPattern')).toBeVisible()
  await page.locator('.app').dispatchEvent('drop', { dataTransfer })
  await expect(page.locator('.file')).toContainText('tee.json')
  await expect(page.locator('.dropPattern')).toHaveCount(0)
  await expect(page.locator('.stats .pass span')).toHaveText('12')
})

test('first visit, real notch exercise and checked copy', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Will your seams')
  await expect(page.locator('figcaption')).toContainText('8.4 mm')
  await click(page, 'After')
  await expect(page.locator('figcaption')).toContainText('Both notches line up')
  await click(page, 'Try the guided example')
  await expect(page.locator('figcaption')).toContainText('260 mm')
  await click(page, 'Compare notches')
  await expect(page.locator('figcaption')).toContainText('8.4 mm')
  const slider = page.getByRole('slider')
  await slider.press('ArrowLeft')
  await expect(page.locator('figcaption')).toContainText('8.3 mm')
  await click(page, 'Reset')
  await click(page, 'Align at 124 mm')
  await expect(slider).toHaveValue('124')
  await click(page, 'Check the result')
  await click(page, 'Open checked example')
  await expect(page).toHaveURL(/#workspace$/)
  await expect(page.locator('.stats .pass span')).toHaveText('2')
  await click(page, 'View measurements')
  await page.locator('article').last().locator('button.finding').click()
  await expect(page.locator('.details')).toContainText('124.0 mm')
})

test('sample cards, isolate matching layers, then resume a session from the guide', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Boxy tee', { exact: true }).click()
  await expect(page.locator('.explain')).toContainText('8.4 mm')
  await click(page, 'Isolate pieces and sizes')
  await expect(page.locator('.trace')).toHaveCount(1)
  await expect(page.locator('.piece')).toHaveCount(2)
  await click(page, 'Show all pieces and sizes')
  await expect(page.locator('.piece')).toHaveCount(4)
  await click(page, 'SeamLint home')
  await page.getByText('Hugo hoodie', { exact: true }).click()
  await expect(page.locator('.explain')).toContainText('After the last notch')
  await click(page, 'Quick guide')
  await click(page, 'Try the guided example')
  await click(page, 'Resume workspace')
  await expect(page.locator('.file')).toContainText('Hugo38.svg')
  await click(page, 'SeamLint home')
  await page.getByText('Pencil dress', { exact: true }).click()
  await expect(page.locator('article')).toHaveCount(11)
})

test('direct file chooser, format help and failure recovery from home', async ({ page }) => {
  await page.goto('/')
  await click(page, 'Supported SVG & JSON')
  await expect(page.getByRole('dialog')).toContainText('GarmentCode')
  await page.keyboard.press('Escape')
  const pending = page.waitForEvent('filechooser')
  await click(page, 'Import pattern')
  await (await pending).setFiles('examples/two-panels.svg')
  await expect(page.locator('.file')).toContainText('two-panels.svg')
  await expect(page.locator('.explain')).toContainText('8.0 mm')
  await click(page, 'SeamLint home')
  const input = page.locator('input[type=file]')
  await input.setInputFiles({
    name: 'example.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF'),
  })
  await expect(page.getByRole('alert')).toContainText('PDF')
  await page.keyboard.press('Escape')
  await click(page, 'Resume workspace')
  await expect(page.locator('.file')).toContainText('two-panels.svg')
})

test('Chinese mobile onboarding, browser back and workspace shortcut', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await click(page, 'Switch to Chinese')
  await click(page, '切换主题')
  await click(page, '跟着示例试一遍')
  await click(page, '比较剪口位置')
  await expect(page.locator('figcaption')).toContainText('错开了 8.4 mm')
  expect(await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await page.goBack()
  await expect(page.locator('.library')).toBeVisible()
  await click(page, '进入工作台')
  await click(page, '结果')
  await expect(page.locator('.explain')).toContainText('剪口')
  await click(page, '只看相关裁片和尺码')
  await expect(page.locator('.piece')).toHaveCount(2)
  await expect(page.locator('.trace')).toHaveCount(1)
})

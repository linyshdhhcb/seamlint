import { test, expect } from '@playwright/test'

// Optional publisher originals. No downloads or external network access during CI.
if (process.env.REAL_PDFS)
  test('40 original PDF pages, 10 graded side pairs and scale references', async ({ page }) => {
    test.setTimeout(180000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    const ready = () => page.locator('.pdfViewport[aria-busy=false]').waitFor()
    const select = page.locator('.pdfBar select').first()
    for (const [file, count] of Object.entries({
      lallie: 2,
      jolene: 2,
      bucket: 2,
      baby: 5,
      cape: 16,
      vest: 13,
    })) {
      await page.locator('input[type=file]').setInputFiles('work/' + file + '.pdf')
      await ready()
      await expect(select.locator('option')).toHaveCount(count)
      if (file === 'lallie') {
        const sizes = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL']
        const reference = [
          631.389, 637.3835, 643.3777, 649.3723, 655.3668, 661.3617, 667.357, 676.3496, 685.3421,
          694.335,
        ]
        for (const [i, size] of sizes.entries()) {
          await page.locator('.pdfBar select').last().selectOption({ label: size })
          await ready()
          await page.locator('.proposal').click({ timeout: 5000 })
          const lengths = (await page.locator('.pdfPick strong').allTextContents()).map(parseFloat)
          expect(lengths[0]).toBeCloseTo(reference[i], 1)
          expect(Math.abs(lengths[0] - lengths[1])).toBeLessThan(0.04)
          await page.getByRole('button', { name: 'Reset selection' }).click()
        }
      }
      if (file === 'jolene') await expect(page.locator('.pdfLines')).toContainText('100.00 mm')
      if (file === 'baby' || file === 'bucket')
        await expect(page.locator('.pdfLines')).toContainText('25.40 mm')
      if (file === 'bucket') {
        await expect(page.locator('.pdfLines')).toContainText('501.88 mm')
        await expect(page.locator('.pdfLines')).toContainText('461.29 mm')
      }
      const totals = []
      for (let i = 1; i <= count; i++) {
        if (i > 1) {
          await select.selectOption(String(i))
          await ready()
        }
        totals.push(await page.locator('.pdfTarget').count())
        if (file === 'vest') await expect(page.getByText('No measurable lines')).toBeVisible()
      }
      console.log(file, totals.join(','))
      await page.keyboard.press('Escape')
    }
    expect(errors).toEqual([])
  })

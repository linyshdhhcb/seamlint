import { test, expect } from '@playwright/test'
import { writeFileSync } from 'node:fs'

// Originals stay under ignored work/. See docs/pdf-tiles.md for sources.
if (process.env.REAL_TILES)
  test('reassemble publisher originals and compare the recovered Lallie seams', async ({ page }) => {
    test.setTimeout(120000)
    await page.goto('/')
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    for (const [name, pages, total, outlines] of [
      ['lallie4', 26, 27, 120],
      ['jolene4', 24, 25, 80],
      ['laura4', 20, 21, 120],
      ['sandy4', 12, 13, 60],
      ['sasha4', 12, 13, 60],
      ['up4', 16, 16, 10],
      ['baby', 2, 5, 3],
      ['cape', 15, 16, 8],
      ['vest', 0, 13, 0],
    ] as const) {
      await page.locator('input[type=file]').setInputFiles('work/' + name + '.pdf')
      await page.getByText('Auto-join pages', { exact: true }).click()
      const info = page.locator('.tileInfo').first()
      if (!pages) {
        await expect(info).toContainText('Could not verify')
        await expect(page.locator('.pdfOutline')).toHaveCount(0)
      } else {
        await expect(info).toContainText(pages + ' of ' + total + ' pages joined', { timeout: 45000 })
        if (name === 'cape') {
          await expect(page.locator('.scanInfo')).toBeVisible()
          const edges = await page.locator('.pdfTarget title').allTextContents()
          for (const edge of edges.slice(0, 4))
            expect(Math.abs(parseFloat(edge.split('·')[1]) - 100)).toBeLessThan(0.8)
        }
        await expect(page.locator('.tileMap rect')).toHaveCount(pages)
        const layer = page.locator('.pdfBar select').last()
        if (name === 'lallie4') {
          for (const [i, size] of [
            'XXS',
            'XS',
            'S',
            'M',
            'L',
            'XL',
            'XXL',
            '3XL',
            '4XL',
            '5XL',
          ].entries()) {
            await layer.selectOption({ label: size })
            await page.locator('.proposal').click()
            const [a, b] = (await page.locator('.pdfPick strong').allTextContents()).map(parseFloat)
            expect(Math.abs(a - b)).toBeLessThan(0.04)
            expect(a).toBeCloseTo(
              [
                631.389, 637.3835, 643.3777, 649.3723, 655.3668, 661.3617, 667.357, 676.3496, 685.3421,
                694.335,
              ][i],
              1,
            )
            await page.getByRole('button', { name: 'Reset selection' }).click()
          }
        }
        if ((await page.locator('.pdfBar select').count()) > 1) await layer.selectOption('')
        await expect(page.locator('.pdfOutline')).toHaveCount(outlines)
        const data = await page.locator('.pdfOutline').evaluateAll((paths) =>
          paths.map((p) => ({
            d: p.getAttribute('d'),
            perimeter: Number(p.getAttribute('data-mm')),
            layer: p.getAttribute('data-layer'),
          })),
        )
        writeFileSync('work/' + name + '.joined.json', JSON.stringify(data))
      }
      await page.keyboard.press('Escape')
    }
    expect(errors).toEqual([])
  })

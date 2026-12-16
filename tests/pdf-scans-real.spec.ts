import { test, expect } from '@playwright/test'

// Download sources and generate the controlled splits as in docs/pdf-scans.md.
if (process.env.REAL_SCANS)
  test('real scans, illustration pages and independent retiled images', async ({ page }) => {
    test.setTimeout(180000)
    await page.goto('/')
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const ready = () => page.locator('.pdfViewport[aria-busy=false]').waitFor()
    const open = async (name: string) => {
      await page.locator('input[type=file]').setInputFiles('work/' + name + '.pdf')
      await ready()
    }
    const perimeters = () =>
      page
        .locator('.pdfOutline')
        .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-mm'))))
    for (const [name, n, expected, dx, dy] of [
      ['toys', 4, 6, 93, 749 / 6],
      ['bunny', 3, 1, 93, 748 / 6],
      ['sc21', 2, 5, 90 + 1 / 6, 802 / 6],
    ] as const) {
      await open(name)
      const select = page.locator('.pdfBar select').first()
      let original: number[] = []
      const counts: number[] = []
      for (let i = 1; i <= (name === 'toys' ? 16 : name === 'bunny' ? 12 : 3); i++) {
        if (i !== 1) {
          await select.selectOption(String(i))
          await ready()
        }
        const lengths = await perimeters()
        counts.push(lengths.length)
        if (i === n) original = lengths
        if (name === 'toys' && [1, 2, 3, 5, 7, 8, 9, 16].includes(i)) expect(lengths).toEqual([])
      }
      console.log(name, counts.join(','))
      expect(original).toHaveLength(expected)
      if (name === 'sc21') {
        await select.selectOption('2')
        await ready()
        const lines = page.locator('.pdfLines')
        await lines.selectOption('2')
        await lines.selectOption('7')
        // Different rasterizers shift endpoints by a fraction of one preview pixel.
        // Bound the physical drift, then require exact agreement throughout the UI.
        const picks = page.locator('.pdfPick strong')
        await expect(picks).toHaveCount(2)
        const [a, b] = (await picks.allTextContents()).map(parseFloat)
        const pixel = 297 / 2400
        expect(Math.abs(a - 40.39)).toBeLessThan(pixel)
        expect(Math.abs(b - 40.19)).toBeLessThan(pixel)
        const difference = (a - b).toFixed(2)
        expect(Math.abs(Number(difference) - 0.2)).toBeLessThan(pixel)
        await expect(page.locator('.pdfPanel')).toContainText(difference + ' mm')
        await page.locator('.scanConfirm input').check()
        await page.getByText('Check lengths', { exact: true }).click()
        const result = page.locator('.manualResult')
        await expect(result).toContainText('A ' + a.toFixed(2) + ' mm · B ' + b.toFixed(2) + ' mm')
        await expect(result).toContainText('+' + Number(difference) + ' mm')
        await expect(result).toContainText('Within tolerance')
        await page.getByText('Reselect PDF lines').click()
        await ready()
        await expect(page.locator('.pdfMark')).toHaveCount(2)
      }
      await page.keyboard.press('Escape')
      for (const grid of [false, true]) {
        await open(name + (grid ? 'Grid' : 'Split'))
        await page.getByText('Auto-join pages').click()
        await expect(page.locator('.tileMap rect')).toHaveCount(grid ? 4 : 2, { timeout: 20000 })
        const shifts = await page.locator('.tileMap g').evaluateAll((groups) =>
          groups.map((g) => {
            const { e, f } = (g as SVGGElement).transform.baseVal.getItem(0).matrix
            return [e, f]
          }),
        )
        expect(shifts[1][0] - shifts[0][0]).toBeCloseTo(dx, 2)
        expect(shifts[1][1] - shifts[0][1]).toBeCloseTo(grid ? 0 : -1, 2)
        if (grid)
          for (const i of [2, 3]) {
            expect(Math.abs(shifts[i][1] - dy)).toBeLessThan(0.35)
            expect(Math.abs(shifts[i][0] - (i === 2 ? 0 : dx))).toBeLessThan(0.35)
          }
        const recovered = await perimeters()
        expect(recovered).toHaveLength(expected)
        const errorsMm = original.map((p, i) => Math.abs(p - recovered[i]))
        console.log(name, grid ? 'grid' : 'pair', shifts, 'perimeter differences', errorsMm)
        expect(Math.max(...errorsMm)).toBeLessThan(4)
        await page.keyboard.press('Escape')
      }
    }
    expect(errors).toEqual([])
  })

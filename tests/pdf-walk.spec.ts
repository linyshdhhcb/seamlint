import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Two equal side seams. Size L has a convincing but misplaced notch on B.
// The second pair has a dart between two points 24 mm apart.
function fixture() {
  const draw = (
    id: string,
    x: number,
    offset: number,
  ) => `/OC /${id} BDC q 2.83464567 0 0 2.83464567 ${x} 100 cm
  0 0 m 0 39 l 7 40 l 0 41 l 0 100 l S
  50 100 m 50 ${41 + offset} l 43 ${40 + offset} l 50 ${39 + offset} l 50 0 l S
  0 115 m 0 215 l S
  50 115 m 50 165 l 44 177 l 50 189 l 50 239 l S
  50 165 m 100 177 l S 100 177 m 50 189 l S
  Q EMC`
  const content = draw('M', 75, 0) + '\n' + draw('L', 91, 6)
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [5 0 R 6 0 R] /D << /Order [5 0 R 6 0 R] >> >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Properties << /M 5 0 R /L 6 0 R >> >> /Contents 4 0 R >>',
    '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream',
    '<< /Type /OCG /Name (M) >>',
    '<< /Type /OCG /Name (L) >>',
  ]
  let text = '%PDF-1.6\n'
  const offsets = objects.map((obj, i) => {
    const n = text.length
    text += i + 1 + ' 0 obj\n' + obj + '\nendobj\n'
    return String(n).padStart(10, '0') + ' 00000 n \n'
  })
  return Buffer.from(
    text +
      'xref\n0 7\n0000000000 65535 f \n' +
      offsets.join('') +
      'trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n' +
      text.length +
      '\n%%EOF\n',
  )
}

test('walk a PDF across notches, inspect one bad grade, stop at a slit and close a dart', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'two-sizes.pdf', mimeType: 'application/pdf', buffer: fixture() })
  await page.locator('.pdfSizes').getByText('M', { exact: true }).click()
  const pick = page.locator('.pdfLines')
  await pick.selectOption('0')
  await pick.selectOption('3')
  await expect(page.locator('.pdfGrades')).toHaveCount(0)
  const span = page.locator('.pdfSpan select')
  await span.selectOption('2')
  await expect(page.locator('.pdfPick strong')).toHaveText(['100.00 mm', '100.00 mm'])
  await expect(page.locator('.pdfMark')).toHaveCount(4)
  await page.locator('.pdfGrades summary').click()
  await expect(page.locator('.pdfGrades')).toContainText('Recheck L first')
  await expect(page.locator('.pdfGrades .error')).toHaveText('-6.00')
  const save = page.waitForEvent('download')
  await page.getByText('Save size comparison (.json)').click()
  const data = JSON.parse(readFileSync(await (await save).path(), 'utf8'))
  expect(data.sizes[1]).toMatchObject({
    name: 'L',
    status: 'error',
    offsets: [{ delta: -6 }],
    total: { delta: 0 },
  })
  await page.locator('.pdfGrades').getByText('L', { exact: true }).click()
  const check = page.getByText('Check lengths', { exact: true })
  await check.click()
  await expect(page.locator('.manualResult')).toContainText('Check the sections')
  await expect(page.getByLabel('Edge B 1')).toHaveValue('46.00')
  await page.getByText('Reselect PDF lines').click()
  await span.selectOption('1')
  await expect(page.locator('.pdfPick strong')).toHaveText(['40.00 mm', '46.00 mm'])
  await check.click()
  await expect(page.locator('.manual')).toContainText('stops at notch 1')
  await expect(page.getByLabel('Edge B 2')).toHaveCount(0)
  await page.getByText('Reselect PDF lines').click()
  await page.getByRole('button', { name: 'Reset selection' }).click()
  await page.locator('.pdfBar select').last().selectOption({ label: 'M' })
  await pick.selectOption('4')
  await pick.selectOption('5')
  await expect(page.locator('.pdfPick strong').last()).toHaveText('63.42 mm')
  await page.locator('.pdfDart input').check()
  await expect(page.locator('.pdfPick strong')).toHaveText(['100.00 mm', '100.00 mm'])
  await check.click()
  await expect(page.locator('.manual')).toContainText('dart closed')
  await expect(page.locator('.manualResult')).toContainText('Within tolerance')
})

if (process.env.REAL_WALK)
  test('published side seams in five untouched multi-size PDFs', async ({ page }) => {
    test.setTimeout(120000)
    await page.goto('/')
    for (const [name, a, b, count, delta] of [
      ['p20belinda', 205, 244, 3, 0.3],
      ['p20sandy', 143, 160, 0, -0.05],
      ['p20mariam', 94, 100, 1, -1.23],
      ['lallie', 117, 129, 0, -0.02],
      ['p20coco', 152, 166, 0, 3.2],
    ] as const) {
      await page.locator('input[type=file]').setInputFiles('work/' + name + '.pdf')
      await page.locator('.pdfSizes').getByText('M', { exact: true }).click()
      if (name === 'p20belinda' || name === 'lallie' || name === 'p20coco')
        await page.locator('.proposal').click()
      else for (const id of [a, b]) await page.locator('.pdfLines').selectOption(String(id))
      if (name === 'p20sandy') {
        await expect(page.locator('.pdfPick strong')).toHaveText(['398.96 mm', '378.81 mm'])
        await page.locator('.pdfDart input').check()
      }
      if (count) await page.locator('.pdfSpan select').selectOption(String(count))
      await page.locator('.pdfGrades summary').click()
      if (name === 'p20coco')
        await expect(page.locator('.pdfGrades')).toContainText('same total difference')
      const save = page.waitForEvent('download')
      await page.getByText('Save size comparison (.json)').click()
      const file = 'work/' + name + '.result20.json'
      await (await save).saveAs(file)
      const report = JSON.parse(readFileSync(file, 'utf8'))
      expect(report.sizes).toHaveLength(10)
      expect(report.sizes[3]).toMatchObject({ name: 'M', lines: [a + 1, b + 1], peak: delta })
      expect(
        report.sizes
          .filter((s: { status: string }) => s.status !== 'pass')
          .map((s: { name: string }) => s.name),
      ).toEqual(
        name === 'p20mariam'
          ? ['XXS']
          : name === 'p20coco'
            ? ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL']
            : [],
      )
      await page.keyboard.press('Escape')
    }
  })

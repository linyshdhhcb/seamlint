// Optional. Run from the repository root after the isolated install in docs/freesewing.md.
// Keep drafting dependencies out of the app and CI. Only use the bundled model inputs.
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import { DOMParser, XMLSerializer } from '@xmldom/xmldom'
import assert from 'node:assert/strict'

const requireDraft = createRequire(new URL('../work/real/package.json', import.meta.url))
const load = (name) => import(pathToFileURL(requireDraft.resolve('@freesewing/' + name)).href)
const models = await load('models')
const xml = new XMLSerializer()
const corpus = {}
mkdirSync('examples/freesewing', { recursive: true })
mkdirSync('tests/fixtures', { recursive: true })
mkdirSync('work/real/raw', { recursive: true })
for (const name of ['Aaron', 'Teagan', 'Sven', 'Penelope', 'Hugo']) {
  const slug = name.toLowerCase()
  const mod = await load(slug)
  const group = name === 'Penelope' ? 'cisFemaleAdult' : 'cisMaleAdult'
  for (const size of models.sizes[group]) {
    const draft = new mod[name]({ measurements: models[group + size], sa: 10 }).draft()
    const raw = draft.render()
    const root = new DOMParser().parseFromString(raw, 'image/svg+xml').documentElement
    assert.equal(root.getAttribute('freesewing'), '4.10.2')
    const id = name + size
    writeFileSync('work/real/raw/' + id + '.svg', raw)
    const sample = size === (name === 'Penelope' ? 34 : 38)
    // Retain the original d, class, notch and placement attributes. Drop branding, text,
    // unrelated panels, dimensions, definitions and (except for examples) cutting lines.
    const container = root.ownerDocument.getElementById('fs-container')
    assert.ok(container)
    for (const child of Array.from(root.childNodes)) if (child !== container) root.removeChild(child)
    for (const top of Array.from(container.childNodes)) {
      const key = top.getAttribute?.('id')
      if (!['front', 'back', 'sleeve'].some((piece) => key === 'fs-stack-' + slug + '.' + piece)) {
        container.removeChild(top)
        continue
      }
      const groups = Array.from(top.getElementsByTagName('g'))
      const part = groups.find((g) => g.getAttribute('id')?.includes('-part-'))
      assert.ok(part)
      const geometry = Array.from(part.childNodes).filter((el) => {
        const cls = el.getAttribute?.('class')
        return (
          (el.localName === 'path' && (cls === 'fabric' || (sample && cls === 'fabric sa'))) ||
          (el.localName === 'use' && ['#notch', '#bnotch'].includes(el.getAttribute('xlink:href')))
        )
      })
      top.textContent = ''
      part.textContent = ''
      for (const el of geometry) part.appendChild(el)
      top.appendChild(part)
    }
    const svg = xml.serializeToString(root).replaceAll('><', '>\n<') + '\n'
    if (sample) writeFileSync('examples/freesewing/' + id + '.svg', svg)
    else corpus[id] = svg
  }
}
writeFileSync('tests/fixtures/freesewing.json', JSON.stringify(corpus, null, 2) + '\n')

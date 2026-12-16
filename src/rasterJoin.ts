import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { type ImagePlacement, type Point } from './pdfLines'
import type { Assembly } from './pdfTiles'
import { grayscale, trace, type Gray } from './raster'

type Sheet = { index: number; width: number; height: number }
type Placement = Sheet & { image: ImagePlacement }
type Cell = Sheet & { x: number; y: number; left: number; top: number }
const mm = 25.4 / 72

function surface(w: number, h: number) {
  if (!(w > 0 && h > 0 && w * h <= 17000000 && w <= 8000 && h <= 8000)) throw Error('Image bounds')
  const c = document.createElement('canvas')
  c.width = Math.round(w)
  c.height = Math.round(h)
  return c
}

// PDF.js may decode the same XObject under different page-local ids.
// Compare the decoded image as well as the dimensions and physical scale.
// Only visible page renders are copied into the result.
async function fingerprint(pg: PDFPageProxy, id: string) {
  const image = await new Promise<{ bitmap?: ImageBitmap; data?: Uint8Array } | null>((resolve) => {
    const objects = id.startsWith('g_') ? pg.commonObjs : pg.objs
    objects.get(id, resolve)
  })
  if (!image) return
  let pixels: Uint8Array | Uint8ClampedArray | undefined = image.data
  if (image.bitmap) {
    const probe = surface(512, 512),
      ctx = probe.getContext('2d')!
    ctx.drawImage(image.bitmap, 0, 0, 512, 512)
    pixels = ctx.getImageData(0, 0, 512, 512).data
    probe.width = 0
  }
  if (!pixels?.length) return
  let hash = 2166136261
  for (const v of pixels) hash = Math.imul(hash ^ v, 16777619)
  return hash
}

export class ImageIndex {
  private groups = new Map<string, Placement[]>()
  private pages: Sheet[] = []
  async add(pg: PDFPageProxy, page: Sheet, images: ImagePlacement[]) {
    const { width, height } = page
    let full = false
    for (const image of images.slice(0, 16)) {
      const {
        w,
        h,
        box,
        size: [sx, sy],
      } = image
      if (sx * sy > width * height * 0.55 && sx <= width * 1.15 && sy <= height * 1.15) full = true
      if (sx < width * 1.15 && sy < height * 1.15) continue
      if (box[2] - box[0] < 15 || box[3] - box[1] < 15 || !Number.isFinite(sx + sy)) continue
      const hash = await fingerprint(pg, image.id)
      if (hash === undefined) continue
      const key = [w, h, hash].join('/')
      const group = this.groups.get(key) ?? []
      group.push({ ...page, image })
      this.groups.set(key, group)
    }
    if (full) this.pages.push(page)
  }
  async join(doc: PDFDocumentProxy, signal: AbortSignal, progress: (n: number) => void) {
    const groups = Array.from(this.groups.values()).sort((a, b) => b.length - a.length)
    for (const group of groups.slice(0, 4)) {
      if (group.length < 2) break
      const [w, h] = group[0].image.size
      const cells: Cell[] = []
      for (const { index, image } of group) {
        const {
          box: [left, top, right, bottom],
          origin: [x, y],
          size: [sx, sy],
        } = image
        if (
          Math.abs(sx / w - 1) > 0.001 ||
          Math.abs(sy / h - 1) > 0.001 ||
          cells.some((c) => c.index === index)
        )
          continue
        cells.push({
          index,
          left,
          top,
          x: left - x,
          y: top - y,
          width: right - left,
          height: bottom - top,
        })
      }
      if (cells.length < 2 || !connected(cells)) continue
      const result = await compose(doc, cells, signal, progress)
      if (result) return result
    }
    // Independent images require actual overlapping ink, not just matching
    // dimensions or adjacent page numbers.
    if (this.pages.length < 2 || this.pages.length > 16) return
    const run: Cell[] = []
    // Keep the previous row for vertical checks. A row break must have
    // independent ink evidence, as must every subsequent horizontal join.
    const row: Gray[] = []
    let previous: Gray | undefined
    let columns = 0
    let retained = 0
    for (const page of this.pages) {
      signal.throwIfAborted()
      progress(page.index)
      const canvas = await render(doc, page.index, 3, signal)
      const gray = grayscale(canvas)
      canvas.width = 0
      const last = run.at(-1)
      const contiguous = last && last.index + 1 === page.index
      let offset =
        contiguous && previous && (!columns || run.length % columns !== 0)
          ? overlap(previous, gray)
          : undefined
      let anchor = last
      if (contiguous && run.length >= 2 && (columns || !offset) && row.length && run[1].x > run[1].y) {
        const col = columns ? run.length % columns : 0
        const above = run[run.length - (columns || run.length)]
        const down = overlap(row[col], gray)
        if (!down || down[1] <= Math.abs(down[0])) break
        if (!columns) columns = run.length
        if (
          col &&
          (!offset ||
            !last ||
            offset[0] <= Math.abs(offset[1]) ||
            Math.hypot(
              last.x + offset[0] / 3 - above.x - down[0] / 3,
              last.y + offset[1] / 3 - above.y - down[1] / 3,
            ) > 0.6)
        )
          break
        offset = down
        anchor = above
        row[col] = gray
      }
      if (!offset) {
        if (run.length >= 2) break
        run.length = 0
        row.length = 0
        retained = 0
      }
      if (!columns) {
        retained += gray.data.length
        if (retained <= 16000000) row.push(gray)
        else row.length = 0
      }
      run.push({
        ...page,
        left: 0,
        top: 0,
        x: anchor && offset ? anchor.x + offset[0] / 3 : 0,
        y: anchor && offset ? anchor.y + offset[1] / 3 : 0,
      })
      previous = gray
    }
    if (columns && run.length % columns) run.splice(run.length - (run.length % columns))
    if (run.length >= 2 && connected(run)) return compose(doc, run, signal, progress)
  }
}

function connected(cells: Cell[]) {
  const seen = new Set([cells[0]])
  for (const a of seen)
    for (const b of cells) {
      if (a === b) continue
      const x = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
      const y = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
      if (x * y > 0.8 * Math.min(a.width * a.height, b.width * b.height) && x > 0 && y > 0) return false
      if (Math.min(x, y) >= -0.35 && Math.max(x, y) > 15) seen.add(b)
    }
  return seen.size === cells.length
}

async function render(doc: PDFDocumentProxy, index: number, ppm: number, signal: AbortSignal) {
  const pg = await doc.getPage(index)
  signal.throwIfAborted()
  const viewport = pg.getViewport({ scale: mm * ppm })
  const canvas = surface(viewport.width, viewport.height)
  const task = pg.render({ canvas, viewport, annotationMode: 0 })
  const cancel = () => task.cancel()
  signal.addEventListener('abort', cancel)
  try {
    await task.promise
    return canvas
  } finally {
    signal.removeEventListener('abort', cancel)
    pg.cleanup()
  }
}

async function compose(
  doc: PDFDocumentProxy,
  cells: Cell[],
  signal: AbortSignal,
  progress: (n: number) => void,
): Promise<Assembly | undefined> {
  const left = Math.min(...cells.map((c) => c.x)),
    top = Math.min(...cells.map((c) => c.y))
  const width = Math.max(...cells.map((c) => c.x + c.width)) - left,
    height = Math.max(...cells.map((c) => c.y + c.height)) - top
  const ppm = Math.min(6, Math.sqrt(14000000 / (width * height)), 7500 / Math.max(width, height))
  if (ppm < 2) return
  const raster = surface(width * ppm, height * ppm),
    ctx = raster.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, raster.width, raster.height)
  for (const c of cells) {
    signal.throwIfAborted()
    progress(c.index)
    c.x -= left
    c.y -= top
    const canvas = await render(doc, c.index, ppm, signal)
    // Round shared endpoints together to avoid subpixel white cracks.
    const x = Math.round(c.x * ppm),
      y = Math.round(c.y * ppm)
    ctx.drawImage(
      canvas,
      c.left * ppm,
      c.top * ppm,
      c.width * ppm,
      c.height * ppm,
      x,
      y,
      Math.round((c.x + c.width) * ppm) - x,
      Math.round((c.y + c.height) * ppm) - y,
    )
    canvas.width = 0
  }
  signal.throwIfAborted()
  const { outlines, lines, polygons } = trace(grayscale(raster), width, height)
  let crosses = false
  for (const [i, o] of outlines.entries()) {
    const points = polygons[i]
    const inside = (c: Cell, [x, y]: number[]) =>
      x >= c.x - 0.5 && x <= c.x + c.width + 0.5 && y >= c.y - 0.5 && y <= c.y + c.height + 0.5
    o.pages = cells.filter((c) => points.some((p) => inside(c, p))).map((c) => c.index)
    if (o.pages.length > 1 && !cells.some((c) => points.every((p) => inside(c, p)))) crosses = true
  }
  if (!crosses || !lines.length) return
  return {
    width,
    height,
    lines,
    outlines,
    cells,
    pitch: [cells[0].width, cells[0].height],
    raster,
    incomplete: 0,
  }
}

// Compare the outer strips in both axes at 3 px/mm. Score symmetric ink
// agreement, rejecting straight parallel rails with no unique displacement.
export function overlap(a: Gray, b: Gray): Point | undefined {
  return register(a, b, 180) ?? register(a, b, 205)
}
function register(a: Gray, b: Gray, threshold: number): Point | undefined {
  const { w, h } = a
  if (b.w !== w || b.h !== h || Math.min(w, h) < 150) return
  const scores: { p: Point; score: number }[] = []
  let remaining = 16000000
  for (const vertical of [false, true]) {
    const length = vertical ? h : w,
      breadth = vertical ? w : h
    const step = vertical ? w : 1,
      stride = vertical ? 1 : w
    const max = Math.floor(length * 0.32)
    const ink: number[][] = []
    const counts = new Int32Array(max + 1)
    for (let x = 0; x < max; x++) {
      const row: number[] = []
      let sum = 0
      for (let y = 6; y < breadth - 6; y++) {
        if (a.data[(length - 1 - x) * step + y * stride] < threshold) row.push(y)
        if (b.data[x * step + y * stride] < threshold) sum++
      }
      ink.push(row)
      counts[x + 1] = counts[x] + sum
    }
    if (
      counts[max] > max * breadth * 0.22 ||
      ink.reduce((n, row) => n + row.length, 0) > max * breadth * 0.22
    )
      continue
    let total = 0,
      min = breadth,
      high = 0
    for (let n = 1; n <= max; n++) {
      const row = ink[n - 1]
      total += row.length
      if (row.length) {
        min = Math.min(min, row[0])
        high = Math.max(high, row.at(-1)!)
      }
      if (
        n < 24 ||
        total < 80 ||
        high - min < 60 ||
        Math.min(total, counts[n]) < 0.76 * Math.max(total, counts[n])
      )
        continue
      remaining -= total * 13
      if (remaining < 0) return
      for (let shift = -6; shift <= 6; shift++) {
        let matches = 0
        for (let i = 0; i < n; i++) {
          const base = (n - 1 - i) * step - shift * stride
          for (const y of ink[i]) if (b.data[base + y * stride] < threshold) matches++
        }
        const score = (2 * matches) / (total + counts[n])
        if (score > 0.65) scores.push({ p: vertical ? [shift, length - n] : [length - n, shift], score })
      }
    }
  }
  const best = scores.sort((a, b) => b.score - a.score)[0]
  if (!best || best.score < 0.76) return
  if (
    scores.some(
      (s) => s.score > best.score - 0.09 && Math.hypot(s.p[0] - best.p[0], s.p[1] - best.p[1]) > 3,
    )
  )
    return
  // A thin stroke halfway between sample columns can lose binary overlap.
  // Verify likely sub-pixel matches against grayscale ink energy.
  const other = scores.find(
    (s) =>
      s !== best &&
      best.score - s.score < 0.035 &&
      Math.hypot(s.p[0] - best.p[0], s.p[1] - best.p[1]) === 1,
  )
  if ((other && best.score < 0.95) || best.score < 0.84) {
    const [x, y] = best.p,
      [u, v] = other?.p ?? best.p
    let dot = 0,
      energy = 0
    for (let j = Math.max(0, y, v); j < h + Math.min(0, y, v); j++)
      for (let i = Math.max(0, x, u); i < w + Math.min(0, x, u); i++) {
        const p = j * w + i
        const m = Math.max(0, 220 - a.data[p])
        const n = Math.max(0, 220 - (b.data[p - x - y * w] + b.data[p - u - v * w]) / 2)
        energy += m * m + n * n
        dot += m * n
      }
    if (energy && (2 * dot) / energy > 0.95) return [(x + u) / 2, (y + v) / 2]
  }
  if (best.score >= 0.84) return best.p
}

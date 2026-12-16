import { ImageIndex } from './rasterJoin'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { extractLines, type ImagePlacement, type Contour } from './pdfLines'
import { assemble, isOutline, type Tile } from './pdfTiles'

export const maxTilePages = 100

export async function scanTiles(
  pdf: typeof import('pdfjs-dist'),
  doc: PDFDocumentProxy,
  signal: AbortSignal,
  progress: (index: number) => void,
) {
  if (doc.numPages > maxTilePages) throw Error('Too many pages')
  const tiles: Tile[] = []
  const images = new ImageIndex()
  let remaining = 240000
  for (let index = 1; index <= doc.numPages; index++) {
    signal.throwIfAborted()
    progress(index)
    const pg = await doc.getPage(index)
    const viewport = pg.getViewport({ scale: 25.4 / 72 })
    const { width, height } = viewport
    if (!(width > 0 && height > 0 && Math.max(width, height) < 30000)) throw Error('Invalid page')
    const contours: Contour[] = []
    const placements: ImagePlacement[] = []
    const ops = await pg.getOperatorList({ annotationMode: pdf.AnnotationMode.DISABLE })
    signal.throwIfAborted()
    extractLines(
      pdf,
      ops,
      viewport,
      (path) => {
        if (!isOutline(path, width, height)) return
        remaining -= path.segments.length
        if (remaining < 0 || contours.length >= 1500) throw Error('Too many curves')
        contours.push(path)
      },
      (im) => placements.push(im),
    )
    await images.add(pg, { index, width, height }, placements)
    const content = await pg.getTextContent()
    const labels = content.items.flatMap((item) =>
      'str' in item && /^Page\s*\d{1,2}[A-Z]$/i.test(item.str.trim()) ? [item.str.trim()] : [],
    )
    tiles.push({ width, height, index, contours, labels })
    pg.cleanup()
  }
  signal.throwIfAborted()
  return assemble(tiles) ?? images.join(doc, signal, progress)
}
